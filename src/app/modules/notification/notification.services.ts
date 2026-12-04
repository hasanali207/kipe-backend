import {
  NotificationChannel,
  NotificationEvent,
  NotificationStatus,
  Prisma,
  ShipmentRecordStatus,
  UserRole,
} from "@prisma/client";
import httpStatus from "http-status";
import { paginationHelper } from "../../../helpers/paginationHelper";
import prisma from "../../../shared/prisma";
import ApiError from "../../errors/ApiErrors";
import { IPaginationOptions } from "../../interfaces/pagination";
import { Actor, getActorScope } from "../shipment/shipment.helpers";
import { DEFAULT_STATUS_SETTINGS } from "../statusSetting/statusSetting.constant";
import {
  DEDUPE_WINDOW_HOURS,
  EVENT_RECIPIENTS,
  NOTIFICATION_SORTABLE_FIELDS,
  NotificationMessages,
  Party,
  STATUS_TO_EVENT,
} from "./notification.constant";
import { sendThroughProvider } from "./notification.provider";
import { TemplateVariables, renderTemplate } from "./notification.render";
import { TSendNotificationPayload } from "./notification.validation";

// ===============================
// SHARED SELECTS
// ===============================

const listInclude = {
  shipment: { select: { id: true, trackingNumber: true, status: true } },
  customer: { select: { id: true, customerNumber: true, name: true } },
} satisfies Prisma.NotificationLogInclude;

// ===============================
// ENGINE
// ===============================

type Person = {
  id: string;
  name: string;
  email: string | null;
  phone: string;
  whatsapp: string | null;
};

// The contact detail each channel needs
const recipientFor = (channel: NotificationChannel, person: Person) => {
  if (channel === NotificationChannel.EMAIL) return person.email;
  if (channel === NotificationChannel.WHATSAPP) return person.whatsapp || person.phone;
  return person.phone;
};

const personSelect = { select: { id: true, name: true, email: true, phone: true, whatsapp: true } };

const formatDate = (date?: Date | null) =>
  date
    ? date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    : "";

// {{trackingNumber}}, {{status}}, ... for one shipment
const loadShipmentContext = async (shipmentId: string) => {
  const shipment = await prisma.shipment.findUnique({
    where: { id: shipmentId },
    select: {
      id: true,
      trackingNumber: true,
      status: true,
      recordStatus: true,
      originCity: true,
      destinationCity: true,
      expectedDeliveryDate: true,
      sender: personSelect,
      receiver: personSelect,
    },
  });

  if (!shipment) return null;

  const [statusSetting, company] = await Promise.all([
    prisma.statusSetting.findUnique({ where: { status: shipment.status } }),
    prisma.companySetting.findUnique({ where: { id: "default" }, select: { companyName: true } }),
  ]);

  const trackingPage = process.env.TRACKING_PAGE_URL?.trim();

  const variables: TemplateVariables = {
    trackingNumber: shipment.trackingNumber,
    status:
      statusSetting?.publicLabel ||
      statusSetting?.label ||
      shipment.status.replaceAll("_", " ").toLowerCase(),
    senderName: shipment.sender.name,
    receiverName: shipment.receiver.name,
    originCity: shipment.originCity,
    destinationCity: shipment.destinationCity,
    expectedDeliveryDate: formatDate(shipment.expectedDeliveryDate),
    trackingUrl: trackingPage
      ? `${trackingPage}${trackingPage.includes("?") ? "&" : "?"}number=${shipment.trackingNumber}`
      : "",
    companyName: company?.companyName ?? "",
  };

  return { shipment, variables };
};

// Creates the log (PENDING), sends through the provider, then marks it SENT or FAILED
const deliver = async (data: {
  shipmentId: string | null;
  customerId: string | null;
  event: NotificationEvent;
  channel: NotificationChannel;
  recipient: string;
  subject: string | null;
  body: string;
}) => {
  const log = await prisma.notificationLog.create({
    data: { ...data, status: NotificationStatus.PENDING },
  });

  try {
    const result = await sendThroughProvider({
      channel: data.channel,
      recipient: data.recipient,
      subject: data.subject,
      body: data.body,
    });

    return prisma.notificationLog.update({
      where: { id: log.id },
      data: {
        status: NotificationStatus.SENT,
        providerRef: result.providerRef,
        sentAt: new Date(),
        error: null,
      },
      include: listInclude,
    });
  } catch (error: any) {
    return prisma.notificationLog.update({
      where: { id: log.id },
      data: {
        status: NotificationStatus.FAILED,
        error: String(error?.message ?? error).slice(0, 500),
      },
      include: listInclude,
    });
  }
};

type SendOptions = {
  channels?: NotificationChannel[];
  parties?: Party[];
  // skip a message that was already sent to the same person recently
  dedupe: boolean;
};

// Sends one event of one shipment to the right people on every active channel
const sendEvent = async (shipmentId: string, event: NotificationEvent, options: SendOptions) => {
  const context = await loadShipmentContext(shipmentId);

  if (!context) {
    throw new ApiError(httpStatus.NOT_FOUND, NotificationMessages.SHIPMENT_NOT_FOUND);
  }

  const { shipment, variables } = context;

  if (shipment.recordStatus === ShipmentRecordStatus.DRAFT) {
    throw new ApiError(httpStatus.BAD_REQUEST, NotificationMessages.SHIPMENT_DRAFT);
  }

  const templates = await prisma.notificationTemplate.findMany({
    where: {
      event,
      isActive: true,
      ...(options.channels ? { channel: { in: options.channels } } : {}),
    },
  });

  const parties = options.parties ?? EVENT_RECIPIENTS[event];
  const logs = [];
  const skipped: { channel: NotificationChannel; party: Party; reason: string }[] = [];
  const since = new Date(Date.now() - DEDUPE_WINDOW_HOURS * 60 * 60 * 1000);

  for (const template of templates) {
    for (const party of parties) {
      const person = party === "SENDER" ? shipment.sender : shipment.receiver;
      const recipient = recipientFor(template.channel, person);

      if (!recipient) {
        skipped.push({ channel: template.channel, party, reason: "No contact detail on file" });
        continue;
      }

      const body = renderTemplate(template.body, variables);
      const subject = template.subject ? renderTemplate(template.subject, variables) : null;

      if (options.dedupe) {
        const duplicate = await prisma.notificationLog.findFirst({
          where: {
            shipmentId,
            event,
            channel: template.channel,
            recipient,
            body,
            status: { in: [NotificationStatus.SENT, NotificationStatus.PENDING] },
            createdAt: { gte: since },
          },
          select: { id: true },
        });

        if (duplicate) {
          skipped.push({ channel: template.channel, party, reason: "Already sent recently" });
          continue;
        }
      }

      logs.push(
        await deliver({
          shipmentId,
          customerId: person.id,
          event,
          channel: template.channel,
          recipient,
          subject,
          body,
        }),
      );
    }
  }

  return { templates: templates.length, logs, skipped };
};

// ===============================
// AUTOMATIC NOTIFICATION (called after a shipment status change)
// Never throws: a notification problem must not break the shipment update.
// Respects the "notify customer" switch of the status setting.
// ===============================

const notifyShipmentEvent = async (shipmentId: string) => {
  const shipment = await prisma.shipment.findUnique({
    where: { id: shipmentId },
    select: { status: true, recordStatus: true },
  });

  if (!shipment || shipment.recordStatus === ShipmentRecordStatus.DRAFT) return;

  const event = STATUS_TO_EVENT[shipment.status];

  if (!event) return;

  const setting = await prisma.statusSetting.findUnique({ where: { status: shipment.status } });

  const notify = setting
    ? setting.notifyCustomer
    : (DEFAULT_STATUS_SETTINGS.find((item) => item.status === shipment.status)?.notifyCustomer ?? false);

  if (!notify) return;

  await sendEvent(shipmentId, event, { dedupe: true });
};

// Fire and forget wrapper used by the controllers
const notifyShipmentStatus = (shipmentId: string) => {
  void notifyShipmentEvent(shipmentId).catch((error) => {
    console.error("NOTIFICATION ERROR:", error?.message ?? error);
  });
};

// ===============================
// MANUAL SEND
// ===============================

const sendNotification = async (payload: TSendNotificationPayload, actor: Actor) => {
  const scope = await getActorScope(actor);

  const allowed = await prisma.shipment.findFirst({
    where: { AND: [{ id: payload.shipmentId }, scope] },
    select: { id: true },
  });

  if (!allowed) {
    throw new ApiError(httpStatus.NOT_FOUND, NotificationMessages.SHIPMENT_NOT_FOUND);
  }

  const result = await sendEvent(payload.shipmentId, payload.event, {
    channels: payload.channels,
    parties: payload.recipients,
    dedupe: false,
  });

  if (result.templates === 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, NotificationMessages.NO_TEMPLATE);
  }

  if (result.logs.length === 0) {
    throw new ApiError(httpStatus.BAD_REQUEST, NotificationMessages.NO_RECIPIENT);
  }

  await prisma.auditLog.create({
    data: {
      userId: actor.id,
      action: "SEND",
      entity: "Notification",
      entityId: payload.shipmentId,
      newData: {
        event: payload.event,
        sent: result.logs.filter((log) => log.status === NotificationStatus.SENT).length,
        failed: result.logs.filter((log) => log.status === NotificationStatus.FAILED).length,
      },
    },
  });

  return { logs: result.logs, skipped: result.skipped };
};

// ===============================
// GET ALL (pagination pattern)
// ===============================

const logScope = async (actor: Actor): Promise<Prisma.NotificationLogWhereInput> => {
  // owner and admin see every log (also test messages without a shipment)
  if (actor.role !== UserRole.BRANCH_STAFF) return {};

  return { shipment: await getActorScope(actor) };
};

const getAllNotifications = async (
  params: {
    searchTerm?: string;
    shipmentId?: string;
    customerId?: string;
    event?: NotificationEvent;
    channel?: NotificationChannel;
    status?: NotificationStatus;
    from?: string;
    to?: string;
  },
  options: IPaginationOptions,
  actor: Actor,
) => {
  const { limit, page, skip, sortBy, sortOrder } = paginationHelper.calculatePagination(options);

  const { searchTerm, shipmentId, customerId, event, channel, status, from, to } = params;

  const conditions: Prisma.NotificationLogWhereInput[] = [await logScope(actor)];

  if (searchTerm) {
    const contains = { contains: searchTerm, mode: "insensitive" as const };

    conditions.push({
      OR: [
        { recipient: contains },
        { subject: contains },
        { body: contains },
        { shipment: { trackingNumber: contains } },
        { customer: { name: contains } },
      ],
    });
  }

  conditions.push({
    ...(shipmentId && { shipmentId }),
    ...(customerId && { customerId }),
    ...(event && { event }),
    ...(channel && { channel }),
    ...(status && { status }),
    ...((from || to) && {
      createdAt: {
        ...(from && { gte: new Date(from) }),
        ...(to && { lte: new Date(to) }),
      },
    }),
  });

  const where: Prisma.NotificationLogWhereInput = { AND: conditions };

  const orderBy =
    sortBy && sortOrder && NOTIFICATION_SORTABLE_FIELDS.includes(sortBy)
      ? { [sortBy]: sortOrder }
      : { createdAt: "desc" as const };

  const [data, total, grouped] = await Promise.all([
    prisma.notificationLog.findMany({ where, skip, take: limit, orderBy, include: listInclude }),
    prisma.notificationLog.count({ where }),
    prisma.notificationLog.groupBy({ by: ["status"], where, _count: { _all: true } }),
  ]);

  const counts = { PENDING: 0, SENT: 0, FAILED: 0 } as Record<NotificationStatus, number>;
  for (const group of grouped) counts[group.status] = group._count._all;

  return { meta: { page, limit, total }, counts, data };
};

// ===============================
// GET BY ID
// ===============================

const getNotificationById = async (id: string, actor: Actor) => {
  const log = await prisma.notificationLog.findFirst({
    where: { AND: [{ id }, await logScope(actor)] },
    include: listInclude,
  });

  if (!log) {
    throw new ApiError(httpStatus.NOT_FOUND, NotificationMessages.NOT_FOUND);
  }

  return log;
};

// ===============================
// RETRY (a failed message, same text and recipient)
// ===============================

const retryNotification = async (id: string, actor: Actor) => {
  const log = await prisma.notificationLog.findFirst({
    where: { AND: [{ id }, await logScope(actor)] },
  });

  if (!log) {
    throw new ApiError(httpStatus.NOT_FOUND, NotificationMessages.NOT_FOUND);
  }

  if (log.status !== NotificationStatus.FAILED) {
    throw new ApiError(httpStatus.BAD_REQUEST, NotificationMessages.ONLY_FAILED_RETRY);
  }

  try {
    const result = await sendThroughProvider({
      channel: log.channel,
      recipient: log.recipient,
      subject: log.subject,
      body: log.body,
    });

    return prisma.notificationLog.update({
      where: { id },
      data: {
        status: NotificationStatus.SENT,
        providerRef: result.providerRef,
        sentAt: new Date(),
        error: null,
      },
      include: listInclude,
    });
  } catch (error: any) {
    return prisma.notificationLog.update({
      where: { id },
      data: { error: String(error?.message ?? error).slice(0, 500) },
      include: listInclude,
    });
  }
};

export const NotificationServices = {
  notifyShipmentStatus,
  notifyShipmentEvent,
  sendNotification,
  getAllNotifications,
  getNotificationById,
  retryNotification,
  // used by the template module (test message and preview)
  loadShipmentContext,
  deliver,
};
