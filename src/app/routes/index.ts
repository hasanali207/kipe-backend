import express from "express";

import { AccountRequestRoutes } from "../modules/accountRequest/accountRequest.route";
import { AuditLogRoutes } from "../modules/auditLog/auditLog.route";
import { AuthRoutes } from "../modules/Auth/auth.route";
import { BranchRoutes } from "../modules/Branch/branch.route";
import { ChargeRoutes } from "../modules/charge/charge.route";
import { CompanySettingRoutes } from "../modules/companySetting/companySetting.route";
import { CustomerRoutes } from "../modules/customer/customer.route";
import { DeliveryRoutes } from "../modules/delivery/delivery.route";
import { InvoiceRoutes } from "../modules/invoice/invoice.route";
import { NotificationRoutes } from "../modules/notification/notification.route";
import { NotificationTemplateRoutes } from "../modules/notificationTemplate/notificationTemplate.route";
import { PackageRoutes } from "../modules/package/package.route";
import { PaymentRoutes } from "../modules/payment/payment.route";
import { PublicTrackingRoutes } from "../modules/publicTracking/publicTracking.route";
import { QuoteRequestRoutes } from "../modules/quoteRequest/quoteRequest.route";
import { ReportRoutes } from "../modules/Report/report.routes";
import { ServiceTypeRoutes } from "../modules/serviceType/serviceType.route";
import { ShipmentRoutes } from "../modules/shipment/shipment.route";
import { ShipmentEventRoutes } from "../modules/shipmentEvent/shipmentEvent.route";
import { ShipmentTransferRoutes } from "../modules/shipmentTransfer/shipmentTransfer.route";
import { StatusSettingRoutes } from "../modules/statusSetting/statusSetting.route";
import { userRoutes } from "../modules/user/user.route";
import { WarehouseLocationRoutes } from "../modules/Warehouselocation/warehouseLocation.route";
import { WebsiteRoutes } from "../modules/website/website.route";

const router = express.Router();

const moduleRoutes = [
  {
    path: "/auth",
    route: AuthRoutes,
  },
  {
    path: "/user",
    route: userRoutes,
  },
  {
    path: "/branches",
    route: BranchRoutes,
  },

  {
    path: "/warehouse-locations",
    route: WarehouseLocationRoutes,
  },
  {
    path: "/customers",
    route: CustomerRoutes,
  },
  {
    path: "/service-types",
    route: ServiceTypeRoutes,
  },
  {
    path: "/company-settings",
    route: CompanySettingRoutes,
  },
  {
    path: "/status-settings",
    route: StatusSettingRoutes,
  },
  {
    path: "/shipments",
    route: ShipmentRoutes,
  },
  {
    path: "/packages",
    route: PackageRoutes,
  },
  {
    path: "/shipment-events",
    route: ShipmentEventRoutes,
  },
  {
    path: "/transfers",
    route: ShipmentTransferRoutes,
  },
  {
    path: "/deliveries",
    route: DeliveryRoutes,
  },
  {
    path: "/charges",
    route: ChargeRoutes,
  },
  {
    path: "/invoices",
    route: InvoiceRoutes,
  },
  {
    path: "/payments",
    route: PaymentRoutes,
  },
  {
    path: "/notification-templates",
    route: NotificationTemplateRoutes,
  },
  {
    path: "/notifications",
    route: NotificationRoutes,
  },
  {
    path: "/audit-logs",
    route: AuditLogRoutes,
  },
  {
    path: "/tracking",
    route: PublicTrackingRoutes,
  },
  {
    path: "/reports",
    route: ReportRoutes,
  },
  {
    path: "/account-requests",
    route: AccountRequestRoutes,
  },
  {
    path: "/website",
    route: WebsiteRoutes,
  },
  {
    path: "/account-requests",
    route: AccountRequestRoutes,
  },
  {
    path: "/quote-requests",
    route: QuoteRequestRoutes,
  },
];

moduleRoutes.forEach((route) => router.use(route.path, route.route));

export default router;
