import { NotificationChannel, NotificationEvent, Prisma } from "@prisma/client";
import httpStatus from "http-status";
import prisma from "../../../shared/prisma";
import ApiError from "../../errors/ApiErrors";
import { Actor } from "../shipment/shipment.helpers";
import {
  ALLOWED_PLACEHOLDERS,
  SAMPLE_VARIABLES,
  findInvalidPlaceholders,
  renderTemplate,
} from "../notification/notification.render";
import { NotificationServices } from "../notification/notification.services";
import {
  DEFAULT_TEMPLATES,
  MAX_BODY_LENGTH,
  TEMPLATE_NULLABLE_FIELDS,
  TEMPLATE_SEARCHABLE_FIELDS,
  TEMPLATE_UPDATABLE_FIELDS,
  TemplateMessages,
} from "./notificationTemplate.constant";
import {
  TCreateTemplatePayload,
  TPreviewTemplatePayload,
  TTestTemplatePayload,
  TUpdateTemplatePayload,
} from "./notificationTemplate.validation";

const toNullable = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

// First use: create the standard templates (inactive). Never again, so a deleted
// template stays deleted.
const ensureDefaults = async () => {
  const count = await prisma.notificationTemplate.count();

  if (count > 0) return;

  const channels = [NotificationChannel.EMAIL, NotificationChannel.SMS];

  await prisma.notificationTemplate.createMany({
    data: DEFAULT_TEMPLATES.flatMap((item) =>
      channels.map((channel) => ({
        event: item.event,
        channel,
        subject: channel === NotificationChannel.EMAIL ? item.subject : null,
        body: item.body,
        isActive: false,
      })),
    ),
    skipDuplicates: true,
  });
};

// Checks that apply to create and update (on the final, merged values)
const assertTemplateContent = (channel: NotificationChannel, subject: string | null, body: string) => {
  if (channel === NotificationChannel.EMAIL && !subject) {
    throw new ApiError(httpStatus.BAD_REQUEST, TemplateMessages.SUBJECT_REQUIRED);
  }

  if (body.length > MAX_BODY_LENGTH[channel]) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `${TemplateMessages.BODY_TOO_LONG} (${channel}: at most ${MAX_BODY_LENGTH[channel]} characters)`,
    );
  }

  const invalid = findInvalidPlaceholders(`${subject ?? ""} ${body}`);

  if (invalid.length > 0) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `${TemplateMessages.BAD_PLACEHOLDERS}: ${invalid.map((item) => `{{${item}}}`).join(", ")}. Allowed: ${ALLOWED_PLACEHOLDERS.map((item) => `{{${item}}}`).join(", ")}`,
    );
  }
};

// ===============================
// CREATE
// ===============================

const createTemplate = async (payload: TCreateTemplatePayload, actor: Actor) => {
  const subject =
    payload.channel === NotificationChannel.EMAIL ? toNullable(payload.subject) : null;
  const body = payload.body.trim();

  assertTemplateContent(payload.channel, subject, body);

  return prisma.$transaction(async (tx) => {
    const exists = await tx.notificationTemplate.findUnique({
      where: { event_channel: { event: payload.event, channel: payload.channel } },
      select: { id: true },
    });

    if (exists) {
      throw new ApiError(httpStatus.CONFLICT, TemplateMessages.EXISTS);
    }

    const template = await tx.notificationTemplate.create({
      data: {
        event: payload.event,
        channel: payload.channel,
        subject,
        body,
        isActive: payload.isActive ?? false,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "CREATE",
        entity: "NotificationTemplate",
        entityId: template.id,
        newData: { event: template.event, channel: template.channel, isActive: template.isActive },
      },
    });

    return template;
  });
};

// ===============================
// GET ALL (small list, no pagination)
// ===============================

const getAllTemplates = async (params: {
  searchTerm?: string;
  event?: NotificationEvent;
  channel?: NotificationChannel;
  isActive?: string;
}) => {
  await ensureDefaults();

  const { searchTerm, event, channel, isActive } = params;

  const where: Prisma.NotificationTemplateWhereInput = {
    ...(searchTerm && {
      OR: TEMPLATE_SEARCHABLE_FIELDS.map((field) => ({
        [field]: { contains: searchTerm, mode: "insensitive" },
      })) as Prisma.NotificationTemplateWhereInput[],
    }),
    ...(event && { event }),
    ...(channel && { channel }),
    ...(isActive !== undefined && { isActive: String(isActive) === "true" }),
  };

  return prisma.notificationTemplate.findMany({
    where,
    orderBy: [{ event: "asc" }, { channel: "asc" }],
  });
};

// ===============================
// PLACEHOLDERS (for the editor)
// ===============================

const getPlaceholders = async () =>
  ALLOWED_PLACEHOLDERS.map((name) => ({
    name,
    token: `{{${name}}}`,
    example: SAMPLE_VARIABLES[name],
  }));

// ===============================
// GET BY ID
// ===============================

const getTemplateById = async (id: string) => {
  const template = await prisma.notificationTemplate.findUnique({ where: { id } });

  if (!template) {
    throw new ApiError(httpStatus.NOT_FOUND, TemplateMessages.NOT_FOUND);
  }

  return template;
};

// ===============================
// UPDATE
// ===============================

const updateTemplate = async (id: string, payload: TUpdateTemplatePayload, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const old = await tx.notificationTemplate.findUnique({ where: { id } });

    if (!old) {
      throw new ApiError(httpStatus.NOT_FOUND, TemplateMessages.NOT_FOUND);
    }

    const data: Record<string, unknown> = {};

    for (const key of TEMPLATE_UPDATABLE_FIELDS) {
      const value = (payload as Record<string, unknown>)[key];
      if (value === undefined) continue;

      data[key] =
        typeof value === "string"
          ? TEMPLATE_NULLABLE_FIELDS.includes(key)
            ? toNullable(value)
            : value.trim()
          : value;
    }

    // SMS / WhatsApp have no subject
    if (old.channel !== NotificationChannel.EMAIL) delete data.subject;

    // check the final text, not only the fields that were sent
    assertTemplateContent(
      old.channel,
      ("subject" in data ? (data.subject as string | null) : old.subject) ?? null,
      ("body" in data ? (data.body as string) : old.body),
    );

    const updated = await tx.notificationTemplate.update({
      where: { id },
      data: data as Prisma.NotificationTemplateUncheckedUpdateInput,
    });

    // Audit only the fields that were sent
    const oldData: Record<string, unknown> = {};
    for (const key of Object.keys(data)) {
      oldData[key] = (old as Record<string, unknown>)[key];
    }

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "UPDATE",
        entity: "NotificationTemplate",
        entityId: id,
        oldData: oldData as Prisma.InputJsonValue,
        newData: data as Prisma.InputJsonValue,
      },
    });

    return updated;
  });
};

// ===============================
// DELETE
// ===============================

const deleteTemplate = async (id: string, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const template = await tx.notificationTemplate.findUnique({ where: { id } });

    if (!template) {
      throw new ApiError(httpStatus.NOT_FOUND, TemplateMessages.NOT_FOUND);
    }

    await tx.notificationTemplate.delete({ where: { id } });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "DELETE",
        entity: "NotificationTemplate",
        entityId: id,
        oldData: { event: template.event, channel: template.channel },
      },
    });

    return { id, message: TemplateMessages.DELETED };
  });
};

// ===============================
// PREVIEW (nothing is sent)
// ===============================

const previewTemplate = async (id: string, payload: TPreviewTemplatePayload) => {
  const template = await getTemplateById(id);

  let variables = SAMPLE_VARIABLES;
  let trackingNumber: string | null = null;

  if (payload.shipmentId) {
    const context = await NotificationServices.loadShipmentContext(payload.shipmentId);

    if (!context) {
      throw new ApiError(httpStatus.NOT_FOUND, TemplateMessages.SHIPMENT_NOT_FOUND);
    }

    variables = context.variables;
    trackingNumber = context.shipment.trackingNumber;
  }

  return {
    channel: template.channel,
    event: template.event,
    usedShipment: trackingNumber,
    subject: template.subject ? renderTemplate(template.subject, variables) : null,
    body: renderTemplate(template.body, variables),
  };
};

// ===============================
// TEST (really sends one message with sample data and logs it)
// ===============================

const testTemplate = async (id: string, payload: TTestTemplatePayload, actor: Actor) => {
  const template = await getTemplateById(id);
  const recipient = payload.recipient.trim();

  if (template.channel === NotificationChannel.EMAIL) {
    if (!/^\S+@\S+\.\S+$/.test(recipient)) {
      throw new ApiError(httpStatus.BAD_REQUEST, TemplateMessages.BAD_EMAIL);
    }
  } else if (!/^\+?[0-9][0-9\s-]{6,18}$/.test(recipient)) {
    throw new ApiError(httpStatus.BAD_REQUEST, TemplateMessages.BAD_PHONE);
  }

  const log = await NotificationServices.deliver({
    shipmentId: null,
    customerId: null,
    event: template.event,
    channel: template.channel,
    recipient,
    subject: template.subject ? renderTemplate(template.subject, SAMPLE_VARIABLES) : null,
    body: `[TEST] ${renderTemplate(template.body, SAMPLE_VARIABLES)}`,
  });

  await prisma.auditLog.create({
    data: {
      userId: actor.id,
      action: "TEST",
      entity: "NotificationTemplate",
      entityId: id,
      newData: { recipient, status: log.status },
    },
  });

  return log;
};

export const NotificationTemplateServices = {
  createTemplate,
  getAllTemplates,
  getPlaceholders,
  getTemplateById,
  updateTemplate,
  deleteTemplate,
  previewTemplate,
  testTemplate,
};
