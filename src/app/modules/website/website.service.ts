import { Locale, Prisma, UserRole } from "@prisma/client";
import crypto from "crypto";
import fs from "fs/promises";
import httpStatus from "http-status";
import path from "path";
import prisma from "../../../shared/prisma";
import ApiError from "../../errors/ApiErrors";
import {
  AVAILABLE_LOCALES,
  DEFAULT_LOCALE,
  MEDIA_DIR,
  MEDIA_MAX_BYTES,
  SECTION_DEFINITIONS,
  SectionContent,
  SectionItem,
  WEBSITE_ICONS,
  WebsiteMessages,
  defaultsOf,
  definitionOf,
} from "./website.constant";

type Actor = { id: string; role: UserRole };

// ---------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------

// "" from a form means "not set"
const clean = <T>(value: T): T | null => {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return (trimmed === "" ? null : trimmed) as T;
  }
  return value ?? null;
};

// copies only the keys that were sent (undefined = leave as it is)
const pickSent = (body: Record<string, unknown>, keys: readonly string[]) => {
  const data: Record<string, unknown> = {};
  for (const key of keys) {
    if (body[key] !== undefined) data[key] = clean(body[key]);
  }
  return data;
};

const normalizeLocale = (value?: string) =>
  AVAILABLE_LOCALES.includes(String(value || "").toUpperCase())
    ? String(value).toUpperCase()
    : DEFAULT_LOCALE;

const cleanItems = (items: unknown): SectionItem[] | null => {
  if (!Array.isArray(items)) return null;

  return items
    .map((raw) => {
      const item: SectionItem = {};
      for (const key of [
        "icon",
        "title",
        "text",
        "value",
        "imageUrl",
        "url",
      ] as const) {
        const value = clean((raw as Record<string, unknown>)?.[key]);
        if (typeof value === "string") item[key] = value;
      }
      if (
        item.icon &&
        !(WEBSITE_ICONS as readonly string[]).includes(item.icon)
      )
        delete item.icon;
      return item;
    })
    .filter((item) => Object.keys(item).length > 0);
};

// Tell the website to drop its cached copy (Next.js revalidateTag). Fire and forget.
const revalidateWebsite = () => {
  const url = process.env.FRONTEND_URL?.replace(/\/$/, "");
  const secret = process.env.REVALIDATE_SECRET;
  if (!url || !secret) return;

  fetch(`${url}/api/revalidate-website`, {
    method: "POST",
    headers: { "x-revalidate-secret": secret },
    signal: AbortSignal.timeout(5000),
  }).catch((error) =>
    console.warn(
      "[website] could not refresh the website cache:",
      error?.message,
    ),
  );
};

const COMPANY_FIELDS = [
  "companyName",
  "logoUrl",
  "email",
  "phone",
  "address",
  "website",
] as const;

const WEBSITE_FIELDS = [
  "logoDarkUrl",
  "faviconUrl",
  "primaryColor",
  "secondaryColor",
  "whatsapp",
  "businessHours",
  "mapEmbedUrl",
  "socialLinks",
  "metaTitle",
  "metaDescription",
  "metaKeywords",
  "ogImageUrl",
  "googleAnalyticsId",
] as const;

// Public brand + contact + SEO (never invoice prefixes or other internal settings)
const loadSettings = async () => {
  const [company, website] = await Promise.all([
    prisma.companySetting.findUnique({
      where: { id: "default" },
      select: {
        companyName: true,
        logoUrl: true,
        email: true,
        phone: true,
        address: true,
        website: true,
      },
    }),
    prisma.websiteSetting.findUnique({ where: { id: "default" } }),
  ]);

  return {
    companyName: company?.companyName ?? "",
    logoUrl: company?.logoUrl ?? null,
    email: company?.email ?? null,
    phone: company?.phone ?? null,
    address: company?.address ?? null,
    website: company?.website ?? null,
    logoDarkUrl: website?.logoDarkUrl ?? null,
    faviconUrl: website?.faviconUrl ?? null,
    primaryColor: website?.primaryColor ?? "#2384c6",
    secondaryColor: website?.secondaryColor ?? null,
    whatsapp: website?.whatsapp ?? null,
    businessHours: website?.businessHours ?? null,
    mapEmbedUrl: website?.mapEmbedUrl ?? null,
    socialLinks:
      (website?.socialLinks as Record<string, string | null> | null) ?? {},
    metaTitle: website?.metaTitle ?? null,
    metaDescription: website?.metaDescription ?? null,
    metaKeywords: website?.metaKeywords ?? null,
    ogImageUrl: website?.ogImageUrl ?? null,
    googleAnalyticsId: website?.googleAnalyticsId ?? null,
  };
};

// ===============================
// PUBLIC: everything the website needs, in one call
// A section uses its own language row, else the main-language (French) row, else the
// built-in default of the asked language. Pictures and links fall back to the French row
// when a translation leaves them empty.
// ===============================

const getPublic = async (localeRaw?: string) => {
  const locale = normalizeLocale(localeRaw);
  const locales =
    locale === DEFAULT_LOCALE ? [DEFAULT_LOCALE] : [locale, DEFAULT_LOCALE];

  const [settings, rows] = await Promise.all([
    loadSettings(),
    prisma.websiteSection.findMany({
      where: { locale: { in: locales as Locale[] } },
    }),
  ]);

  const rowOf = (key: string, lang: string) =>
    rows.find((row) => row.key === key && row.locale === lang);

  const sections: Record<string, SectionContent & { isVisible: boolean }> = {};

  for (const definition of SECTION_DEFINITIONS) {
    const own = rowOf(definition.key, locale);
    const main = rowOf(definition.key, DEFAULT_LOCALE);
    const source = own ?? main;

    if (!source) {
      const defaults = defaultsOf(definition, locale);
      sections[definition.key] = {
        ...defaults,
        isVisible: defaults.isVisible ?? true,
      };
      continue;
    }

    sections[definition.key] = {
      title: source.title,
      subtitle: source.subtitle,
      body: source.body,
      imageUrl: source.imageUrl ?? main?.imageUrl ?? null,
      buttonText: source.buttonText,
      buttonUrl: source.buttonUrl ?? main?.buttonUrl ?? null,
      items: (source.items as SectionItem[] | null) ?? null,
      isVisible: source.isVisible,
    };
  }

  return { locale, availableLocales: AVAILABLE_LOCALES, settings, sections };
};

// ===============================
// ADMIN: settings + every section definition + every saved row
// ===============================

const getAdmin = async () => {
  const [settings, rows] = await Promise.all([
    loadSettings(),
    prisma.websiteSection.findMany({
      orderBy: [{ key: "asc" }, { locale: "asc" }],
    }),
  ]);

  return {
    settings,
    definitions: SECTION_DEFINITIONS,
    sections: rows,
    icons: WEBSITE_ICONS,
    locales: AVAILABLE_LOCALES,
  };
};

// ===============================
// ADMIN: brand, contact, SEO
// ===============================

const updateSettings = async (body: Record<string, unknown>, actor: Actor) => {
  const companyData = pickSent(body, COMPANY_FIELDS);
  const websiteData = pickSent(body, WEBSITE_FIELDS);

  if ("companyName" in companyData && !companyData.companyName) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Company name is required");
  }

  if ("socialLinks" in websiteData) {
    const links = (websiteData.socialLinks ?? {}) as Record<string, unknown>;
    const kept: Record<string, string> = {};
    for (const [name, url] of Object.entries(links)) {
      const value = clean(url);
      if (typeof value === "string") kept[name] = value;
    }
    websiteData.socialLinks = Object.keys(kept).length ? kept : Prisma.DbNull;
  }

  const before = await loadSettings();

  await prisma.$transaction(async (tx) => {
    if (Object.keys(companyData).length) {
      await tx.companySetting.upsert({
        where: { id: "default" },
        update: companyData as Prisma.CompanySettingUpdateInput,
        create: {
          id: "default",
          ...(companyData as Prisma.CompanySettingUncheckedCreateInput),
          companyName: (companyData.companyName as string) || "My Company",
        },
      });
    }

    if (Object.keys(websiteData).length) {
      await tx.websiteSetting.upsert({
        where: { id: "default" },
        update: websiteData as Prisma.WebsiteSettingUpdateInput,
        create: {
          id: "default",
          ...(websiteData as Prisma.WebsiteSettingCreateInput),
        },
      });
    }

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "UPDATE",
        entity: "WebsiteSetting",
        entityId: "default",
        oldData: before as unknown as Prisma.InputJsonValue,
        newData: {
          ...companyData,
          ...websiteData,
        } as unknown as Prisma.InputJsonValue,
      },
    });
  });

  revalidateWebsite();

  return loadSettings();
};

// ===============================
// ADMIN: one section, one language
// ===============================

const upsertSection = async (
  key: string,
  localeRaw: string | undefined,
  body: Record<string, unknown>,
  actor: Actor,
) => {
  const definition = definitionOf(key);
  if (!definition)
    throw new ApiError(httpStatus.NOT_FOUND, WebsiteMessages.UNKNOWN_SECTION);

  const locale = normalizeLocale(localeRaw) as Locale;

  // only the fields this section uses are saved
  const data: Prisma.WebsiteSectionUncheckedCreateInput = {
    key,
    locale,
    updatedBy: actor.id,
  };

  for (const field of definition.fields) {
    if (field === "items") continue;
    if (body[field] !== undefined)
      (data as Record<string, unknown>)[field] = clean(body[field]);
  }

  if (definition.fields.includes("items") && body.items !== undefined) {
    const allowed = new Set(definition.itemFields ?? []);
    const items = (cleanItems(body.items) ?? [])
      .map((item) =>
        Object.fromEntries(
          Object.entries(item).filter(([name]) => allowed.has(name as never)),
        ),
      )
      .filter((item) => Object.keys(item).length > 0);

    if (definition.maxItems && items.length > definition.maxItems) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        `${definition.label} can have at most ${definition.maxItems} ${(definition.itemLabel || "item").toLowerCase()}s`,
      );
    }

    data.items = items.length
      ? (items as Prisma.InputJsonValue)
      : Prisma.DbNull;
  }

  if (typeof body.isVisible === "boolean") data.isVisible = body.isVisible;

  const { key: _key, locale: _locale, ...update } = data;

  const section = await prisma.websiteSection.upsert({
    where: { key_locale: { key, locale } },
    update,
    create: data,
  });

  await prisma.auditLog.create({
    data: {
      userId: actor.id,
      action: "UPDATE",
      entity: "WebsiteSection",
      entityId: `${key}:${locale}`,
      newData: update as unknown as Prisma.InputJsonValue,
    },
  });

  revalidateWebsite();

  return section;
};

// Back to the built-in default (or to English, for a translation)
const resetSection = async (
  key: string,
  localeRaw: string | undefined,
  actor: Actor,
) => {
  if (!definitionOf(key))
    throw new ApiError(httpStatus.NOT_FOUND, WebsiteMessages.UNKNOWN_SECTION);

  const locale = normalizeLocale(localeRaw) as Locale;

  await prisma.websiteSection.deleteMany({ where: { key, locale } });

  await prisma.auditLog.create({
    data: {
      userId: actor.id,
      action: "RESET",
      entity: "WebsiteSection",
      entityId: `${key}:${locale}`,
    },
  });

  revalidateWebsite();

  return null;
};

// ===============================
// ADMIN: pictures
// Saved in this company's own folder (uploads/website), served at /uploads/website/...
// The type is read from the file's first bytes, not from its name. SVG is not accepted:
// an SVG can carry script that would run on the API's domain.
// ===============================

const IMAGE_TYPES: {
  ext: string;
  mime: string;
  match: (b: Buffer) => boolean;
}[] = [
  {
    ext: "png",
    mime: "image/png",
    match: (b) =>
      b
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  {
    ext: "jpg",
    mime: "image/jpeg",
    match: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  {
    ext: "webp",
    mime: "image/webp",
    match: (b) =>
      b.toString("ascii", 0, 4) === "RIFF" &&
      b.toString("ascii", 8, 12) === "WEBP",
  },
  {
    ext: "gif",
    mime: "image/gif",
    match: (b) => b.toString("ascii", 0, 4) === "GIF8",
  },
  {
    ext: "ico",
    mime: "image/x-icon",
    match: (b) => b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0,
  },
];

const uploadMedia = async (
  file: { buffer: Buffer; originalname: string; size: number } | undefined,
  alt: string | undefined,
  baseUrl: string,
  actor: Actor,
) => {
  if (!file)
    throw new ApiError(httpStatus.BAD_REQUEST, "Choose an image to upload");
  if (file.size > MEDIA_MAX_BYTES)
    throw new ApiError(httpStatus.BAD_REQUEST, "Image must be 5 MB or smaller");

  const type = IMAGE_TYPES.find((candidate) => candidate.match(file.buffer));
  if (!type)
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      "Use a PNG, JPG, WEBP, GIF or ICO image",
    );

  const name = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${type.ext}`;
  const dir = path.join(process.cwd(), MEDIA_DIR);

  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, name), file.buffer);

  const publicBase = (process.env.API_PUBLIC_URL || baseUrl).replace(/\/$/, "");

  return prisma.websiteMedia.create({
    data: {
      url: `${publicBase}/${MEDIA_DIR}/${name}`,
      fileName: name,
      mimeType: type.mime,
      size: file.size,
      alt: clean(alt) as string | null,
      uploadedBy: actor.id,
    },
  });
};

const listMedia = async () =>
  prisma.websiteMedia.findMany({ orderBy: { createdAt: "desc" }, take: 200 });

const deleteMedia = async (id: string, actor: Actor) => {
  const media = await prisma.websiteMedia.findUnique({ where: { id } });
  if (!media) throw new ApiError(httpStatus.NOT_FOUND, "Image not found");

  await prisma.websiteMedia.delete({ where: { id } });

  // basename: a stored name can never point outside the uploads folder
  await fs
    .unlink(path.join(process.cwd(), MEDIA_DIR, path.basename(media.fileName)))
    .catch(() => undefined);

  await prisma.auditLog.create({
    data: {
      userId: actor.id,
      action: "DELETE",
      entity: "WebsiteMedia",
      entityId: id,
      oldData: { url: media.url },
    },
  });

  return null;
};

export const WebsiteServices = {
  getPublic,
  getAdmin,
  updateSettings,
  upsertSection,
  resetSection,
  uploadMedia,
  listMedia,
  deleteMedia,
};
