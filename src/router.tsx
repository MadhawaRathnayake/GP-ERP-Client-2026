import { lazy } from "react"
import { createBrowserRouter } from "react-router-dom"
import { AppLayout } from "@/app/layout/AppLayout"
import { adminPermissions } from "@/app/layout/navigation"
import { RequireMasterData } from "@/app/RequireMasterData"
import { RequirePermission } from "@/app/RequirePermission"
import { NotFoundPage } from "@/components/StatusView"
import { LoginPage } from "@/pages/Login/LoginPage"

const InvoiceReportPage = lazy(() =>
  import("@/pages/Reports/InvoiceReport/InvoiceReportPage").then((m) => ({ default: m.InvoiceReportPage })),
)
const QuotationReportPage = lazy(() =>
  import("@/pages/Reports/QuotationReport/QuotationReportPage").then((m) => ({ default: m.QuotationReportPage })),
)
const SalesSummaryPage = lazy(() =>
  import("@/pages/Reports/SalesSummary/SalesSummaryPage").then((m) => ({ default: m.SalesSummaryPage })),
)
const ItemReportPage = lazy(() =>
  import("@/pages/Reports/ItemReport/ItemReportPage").then((m) => ({ default: m.ItemReportPage })),
)
const AdminPage = lazy(() => import("@/pages/Admin/AdminPage").then((m) => ({ default: m.AdminPage })))
const EditRolePage = lazy(() => import("@/pages/Admin/EditRolePage").then((m) => ({ default: m.EditRolePage })))
const EditUserPage = lazy(() => import("@/pages/Admin/EditUserPage").then((m) => ({ default: m.EditUserPage })))
const AccessoriesPage = lazy(() => import("@/pages/Accessories/AccessoriesPage").then((m) => ({ default: m.AccessoriesPage })))
const CategoriesPage = lazy(() => import("@/pages/Categories/CategoriesPage").then((m) => ({ default: m.CategoriesPage })))
const SerialItemPage = lazy(() => import("@/pages/SerialItems/SerialItemPage").then((m) => ({ default: m.SerialItemPage })))
const SerialItemsPage = lazy(() => import("@/pages/SerialItems/SerialItemsPage").then((m) => ({ default: m.SerialItemsPage })))
const CreateCustomerPage = lazy(() => import("@/pages/Customers/CreateCustomerPage").then((m) => ({ default: m.CreateCustomerPage })))
const CustomerPage = lazy(() => import("@/pages/Customers/CustomerPage").then((m) => ({ default: m.CustomerPage })))
const CustomersPage = lazy(() => import("@/pages/Customers/CustomersPage").then((m) => ({ default: m.CustomersPage })))
const EditCustomerPage = lazy(() => import("@/pages/Customers/EditCustomerPage").then((m) => ({ default: m.EditCustomerPage })))
const DashboardPage = lazy(() => import("@/pages/Dashboard/DashboardPage").then((m) => ({ default: m.DashboardPage })))
const DeliveryNotePage = lazy(() => import("@/pages/DeliveryNotes/DeliveryNotePage").then((m) => ({ default: m.DeliveryNotePage })))
const DeliveryNotesPage = lazy(() => import("@/pages/DeliveryNotes/DeliveryNotesPage").then((m) => ({ default: m.DeliveryNotesPage })))
const CreateInvoicePage = lazy(() => import("@/pages/MoneyDocuments/Invoices/CreateInvoicePage").then((m) => ({ default: m.CreateInvoicePage })))
const EditInvoicePage = lazy(() => import("@/pages/MoneyDocuments/Invoices/EditInvoicePage").then((m) => ({ default: m.EditInvoicePage })))
const InvoicePage = lazy(() => import("@/pages/MoneyDocuments/Invoices/InvoicePage").then((m) => ({ default: m.InvoicePage })))
const InvoiceSerialsPage = lazy(() => import("@/pages/MoneyDocuments/Invoices/InvoiceSerialsPage").then((m) => ({ default: m.InvoiceSerialsPage })))
const InvoicesPage = lazy(() => import("@/pages/MoneyDocuments/Invoices/InvoicesPage").then((m) => ({ default: m.InvoicesPage })))
const CreateInternalRequisitionPage = lazy(() => import("@/pages/InternalRequisitions/CreateInternalRequisitionPage").then((m) => ({ default: m.CreateInternalRequisitionPage })))
const EditInternalRequisitionPage = lazy(() => import("@/pages/InternalRequisitions/EditInternalRequisitionPage").then((m) => ({ default: m.EditInternalRequisitionPage })))
const InternalRequisitionPage = lazy(() => import("@/pages/InternalRequisitions/InternalRequisitionPage").then((m) => ({ default: m.InternalRequisitionPage })))
const InternalRequisitionsPage = lazy(() => import("@/pages/InternalRequisitions/InternalRequisitionsPage").then((m) => ({ default: m.InternalRequisitionsPage })))
const CreatePurchaseOrderPage = lazy(() => import("@/pages/MoneyDocuments/PurchaseOrders/CreatePurchaseOrderPage").then((m) => ({ default: m.CreatePurchaseOrderPage })))
const EditPurchaseOrderPage = lazy(() => import("@/pages/MoneyDocuments/PurchaseOrders/EditPurchaseOrderPage").then((m) => ({ default: m.EditPurchaseOrderPage })))
const PurchaseOrderPage = lazy(() => import("@/pages/MoneyDocuments/PurchaseOrders/PurchaseOrderPage").then((m) => ({ default: m.PurchaseOrderPage })))
const PurchaseOrdersPage = lazy(() => import("@/pages/MoneyDocuments/PurchaseOrders/PurchaseOrdersPage").then((m) => ({ default: m.PurchaseOrdersPage })))
const GoodsReceivedNoteDeliveryPage = lazy(() => import("@/pages/GoodsReceivedNotes/GoodsReceivedNoteDeliveryPage").then((m) => ({ default: m.GoodsReceivedNoteDeliveryPage })))
const GoodsReceivedNoteSerialsPage = lazy(() => import("@/pages/GoodsReceivedNotes/GoodsReceivedNoteSerialsPage").then((m) => ({ default: m.GoodsReceivedNoteSerialsPage })))
const GoodsReceivedNotePage = lazy(() => import("@/pages/GoodsReceivedNotes/GoodsReceivedNotePage").then((m) => ({ default: m.GoodsReceivedNotePage })))
const StockTransfersPage = lazy(() => import("@/pages/StockTransfers/StockTransfersPage").then((m) => ({ default: m.StockTransfersPage })))
const CreateStockTransferPage = lazy(() => import("@/pages/StockTransfers/CreateStockTransferPage").then((m) => ({ default: m.CreateStockTransferPage })))
const EditStockTransferPage = lazy(() => import("@/pages/StockTransfers/EditStockTransferPage").then((m) => ({ default: m.EditStockTransferPage })))
const StockTransferPage = lazy(() => import("@/pages/StockTransfers/StockTransferPage").then((m) => ({ default: m.StockTransferPage })))
const StockTransferShipmentPage = lazy(() => import("@/pages/StockTransfers/StockTransferShipmentPage").then((m) => ({ default: m.StockTransferShipmentPage })))
const StockTransferReceiptPage = lazy(() => import("@/pages/StockTransfers/StockTransferReceiptPage").then((m) => ({ default: m.StockTransferReceiptPage })))
const StockAdjustmentsPage = lazy(() => import("@/pages/StockAdjustments/StockAdjustmentsPage").then((m) => ({ default: m.StockAdjustmentsPage })))
const StockAdjustmentPage = lazy(() => import("@/pages/StockAdjustments/StockAdjustmentPage").then((m) => ({ default: m.StockAdjustmentPage })))
const RepairReceivedNotesPage = lazy(() => import("@/pages/RepairReceivedNotes/RepairReceivedNotesPage").then((m) => ({ default: m.RepairReceivedNotesPage })))
const CreateRepairReceivedNotePage = lazy(() => import("@/pages/RepairReceivedNotes/CreateRepairReceivedNotePage").then((m) => ({ default: m.CreateRepairReceivedNotePage })))
const EditRepairReceivedNotePage = lazy(() => import("@/pages/RepairReceivedNotes/EditRepairReceivedNotePage").then((m) => ({ default: m.EditRepairReceivedNotePage })))
const RepairReceivedNotePage = lazy(() => import("@/pages/RepairReceivedNotes/RepairReceivedNotePage").then((m) => ({ default: m.RepairReceivedNotePage })))
const RepairsPage = lazy(() => import("@/pages/Repairs/RepairsPage").then((m) => ({ default: m.RepairsPage })))
const CreateRepairPage = lazy(() => import("@/pages/Repairs/CreateRepairPage").then((m) => ({ default: m.CreateRepairPage })))
const EditRepairPage = lazy(() => import("@/pages/Repairs/EditRepairPage").then((m) => ({ default: m.EditRepairPage })))
const RepairPage = lazy(() => import("@/pages/Repairs/RepairPage").then((m) => ({ default: m.RepairPage })))
const RepairInvoicesPage = lazy(() => import("@/pages/MoneyDocuments/RepairInvoices/RepairInvoicesPage").then((m) => ({ default: m.RepairInvoicesPage })))
const CreateRepairInvoicePage = lazy(() => import("@/pages/MoneyDocuments/RepairInvoices/CreateRepairInvoicePage").then((m) => ({ default: m.CreateRepairInvoicePage })))
const EditRepairInvoicePage = lazy(() => import("@/pages/MoneyDocuments/RepairInvoices/EditRepairInvoicePage").then((m) => ({ default: m.EditRepairInvoicePage })))
const RepairInvoicePage = lazy(() => import("@/pages/MoneyDocuments/RepairInvoices/RepairInvoicePage").then((m) => ({ default: m.RepairInvoicePage })))
const TroubleshootsPage = lazy(() => import("@/pages/Troubleshoots/TroubleshootsPage").then((m) => ({ default: m.TroubleshootsPage })))
const CreateTroubleshootPage = lazy(() => import("@/pages/Troubleshoots/CreateTroubleshootPage").then((m) => ({ default: m.CreateTroubleshootPage })))
const EditTroubleshootPage = lazy(() => import("@/pages/Troubleshoots/EditTroubleshootPage").then((m) => ({ default: m.EditTroubleshootPage })))
const TroubleshootPage = lazy(() => import("@/pages/Troubleshoots/TroubleshootPage").then((m) => ({ default: m.TroubleshootPage })))
const TroubleshootEmailPage = lazy(() => import("@/pages/Troubleshoots/TroubleshootEmailPage").then((m) => ({ default: m.TroubleshootEmailPage })))
const WarrantyInvoicesPage = lazy(() => import("@/pages/MoneyDocuments/WarrantyInvoices/WarrantyInvoicesPage").then((m) => ({ default: m.WarrantyInvoicesPage })))
const CreateWarrantyInvoicePage = lazy(() => import("@/pages/MoneyDocuments/WarrantyInvoices/CreateWarrantyInvoicePage").then((m) => ({ default: m.CreateWarrantyInvoicePage })))
const EditWarrantyInvoicePage = lazy(() => import("@/pages/MoneyDocuments/WarrantyInvoices/EditWarrantyInvoicePage").then((m) => ({ default: m.EditWarrantyInvoicePage })))
const WarrantyInvoicePage = lazy(() => import("@/pages/MoneyDocuments/WarrantyInvoices/WarrantyInvoicePage").then((m) => ({ default: m.WarrantyInvoicePage })))
const WarrantyInvoiceSerialsPage = lazy(() => import("@/pages/MoneyDocuments/WarrantyInvoices/WarrantyInvoiceSerialsPage").then((m) => ({ default: m.WarrantyInvoiceSerialsPage })))
const GoodsReceivedNotesPage = lazy(() => import("@/pages/GoodsReceivedNotes/GoodsReceivedNotesPage").then((m) => ({ default: m.GoodsReceivedNotesPage })))
const SalesOverviewPage = lazy(() => import("@/pages/SalesOverview/SalesOverviewPage").then((m) => ({ default: m.SalesOverviewPage })))
const SalesOrderPage = lazy(() => import("@/pages/SalesOverview/SalesOrderPage").then((m) => ({ default: m.SalesOrderPage })))
const PurchaseOverviewPage = lazy(() => import("@/pages/PurchaseOverview/PurchaseOverviewPage").then((m) => ({ default: m.PurchaseOverviewPage })))
const ProcurementOrderPage = lazy(() => import("@/pages/PurchaseOverview/ProcurementOrderPage").then((m) => ({ default: m.ProcurementOrderPage })))
const CreateProductPage = lazy(() => import("@/pages/Products/CreateProductPage").then((m) => ({ default: m.CreateProductPage })))
const EditProductPage = lazy(() => import("@/pages/Products/EditProductPage").then((m) => ({ default: m.EditProductPage })))
const ProductPage = lazy(() => import("@/pages/Products/ProductPage").then((m) => ({ default: m.ProductPage })))
const ProductsPage = lazy(() => import("@/pages/Products/ProductsPage").then((m) => ({ default: m.ProductsPage })))
const CreateQuotationPage = lazy(() => import("@/pages/MoneyDocuments/Quotations/CreateQuotationPage").then((m) => ({ default: m.CreateQuotationPage })))
const EditQuotationPage = lazy(() => import("@/pages/MoneyDocuments/Quotations/EditQuotationPage").then((m) => ({ default: m.EditQuotationPage })))
const QuotationPage = lazy(() => import("@/pages/MoneyDocuments/Quotations/QuotationPage").then((m) => ({ default: m.QuotationPage })))
const QuotationsPage = lazy(() => import("@/pages/MoneyDocuments/Quotations/QuotationsPage").then((m) => ({ default: m.QuotationsPage })))
const ReportPage = lazy(() => import("@/pages/Reports/ReportPage").then((m) => ({ default: m.ReportPage })))
const SuppliersPage = lazy(() => import("@/pages/Suppliers/SuppliersPage").then((m) => ({ default: m.SuppliersPage })))
const SupplierPage = lazy(() => import("@/pages/Suppliers/SupplierPage").then((m) => ({ default: m.SupplierPage })))
const EditSupplierPage = lazy(() => import("@/pages/Suppliers/EditSupplierPage").then((m) => ({ default: m.EditSupplierPage })))
const CreateSupplierPage = lazy(() => import("@/pages/Suppliers/CreateSupplierPage").then((m) => ({ default: m.CreateSupplierPage })))

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  {
    // Everything inside needs a signed-in user (AppLayout redirects to /login), so unknown URLs show 404 only after sign-in.
    path: "/",
    element: <AppLayout />,
    children: [
      {
        index: true,
        element: (
          <RequirePermission permission="DASHBOARD.VIEW" redirect>
            <DashboardPage />
          </RequirePermission>
        ),
      },
      {
        path: "products",
        element: (
          <RequirePermission permission="PRODUCTS.VIEW">
            <ProductsPage />
          </RequirePermission>
        ),
      },
      {
        path: "products/create",
        element: (
          <RequirePermission permission="PRODUCTS.CREATE">
            <CreateProductPage />
          </RequirePermission>
        ),
      },
      {
        path: "products/categories",
        element: (
          <RequirePermission permission="PRODUCTS.VIEW">
            <CategoriesPage />
          </RequirePermission>
        ),
      },
      {
        path: "products/accessories",
        element: (
          <RequirePermission permission="ACCESSORIES.VIEW">
            <AccessoriesPage />
          </RequirePermission>
        ),
      },
      {
        path: "serial-items",
        element: (
          <RequirePermission permission="SERIAL_ITEMS.VIEW">
            <SerialItemsPage />
          </RequirePermission>
        ),
      },
      {
        path: "serial-items/:id",
        element: (
          <RequirePermission permission="SERIAL_ITEMS.VIEW">
            <SerialItemPage />
          </RequirePermission>
        ),
      },
      {
        path: "products/:id",
        element: (
          <RequirePermission permission="PRODUCTS.VIEW">
            <ProductPage />
          </RequirePermission>
        ),
      },
      {
        path: "products/:id/edit",
        element: (
          <RequirePermission permission="PRODUCTS.EDIT">
            <EditProductPage />
          </RequirePermission>
        ),
      },
      {
        path: "customers",
        element: (
          <RequirePermission permission="CUSTOMERS.VIEW">
            <CustomersPage />
          </RequirePermission>
        ),
      },
      {
        path: "customers/create",
        element: (
          <RequirePermission permission="CUSTOMERS.CREATE">
            <CreateCustomerPage />
          </RequirePermission>
        ),
      },
      {
        path: "customers/:id",
        element: (
          <RequirePermission permission="CUSTOMERS.VIEW">
            <CustomerPage />
          </RequirePermission>
        ),
      },
      {
        path: "customers/:id/edit",
        element: (
          <RequirePermission permission="CUSTOMERS.EDIT">
            <EditCustomerPage />
          </RequirePermission>
        ),
      },
      {
        path: "suppliers",
        element: (
          <RequirePermission permission="SUPPLIERS.VIEW">
            <SuppliersPage />
          </RequirePermission>
        ),
      },
      {
        path: "suppliers/:id",
        element: (
          <RequirePermission permission="SUPPLIERS.VIEW">
            <SupplierPage />
          </RequirePermission>
        ),
      },
      {
        path: "suppliers/create",
        element: (
          <RequirePermission permission="SUPPLIERS.CREATE">
            <CreateSupplierPage />
          </RequirePermission>
        ),
      },
      {
        path: "suppliers/:id/edit",
        element: (
          <RequirePermission permission="SUPPLIERS.EDIT">
            <EditSupplierPage />
          </RequirePermission>
        )
      },
      {
        path: "quotations",
        element: (
          <RequirePermission permission="QUOTATIONS.VIEW">
            <QuotationsPage />
          </RequirePermission>
        ),
      },
      {
        path: "quotations/create",
        element: (
          <RequirePermission permission="QUOTATIONS.CREATE">
            <RequireMasterData lists={["customers", "products"]}>
              <CreateQuotationPage />
            </RequireMasterData>
          </RequirePermission>
        ),
      },
      {
        path: "quotations/:id",
        element: (
          <RequirePermission permission="QUOTATIONS.VIEW">
            <QuotationPage />
          </RequirePermission>
        ),
      },
      {
        path: "quotations/:id/edit",
        element: (
          <RequirePermission permission="QUOTATIONS.EDIT">
            <RequireMasterData lists={["customers", "products"]}>
              <EditQuotationPage />
            </RequireMasterData>
          </RequirePermission>
        ),
      },
      {
        path: "invoices",
        element: (
          <RequirePermission permission="INVOICES.VIEW">
            <InvoicesPage />
          </RequirePermission>
        ),
      },
      {
        // From a quotation (?quotationId=, needs INVOICES.CREATE) or without one (INVOICES.CREATE_DIRECT); the page
        // checks which.
        path: "invoices/create",
        element: (
          <RequirePermission permission="INVOICES.VIEW">
            <RequireMasterData lists={["customers", "products"]}>
              <CreateInvoicePage />
            </RequireMasterData>
          </RequirePermission>
        ),
      },
      {
        path: "invoices/:id",
        element: (
          <RequirePermission permission="INVOICES.VIEW">
            <InvoicePage />
          </RequirePermission>
        ),
      },
      {
        path: "invoices/:id/serials",
        element: (
          <RequirePermission permission="INVOICES.ADD_SERIALS">
            <InvoiceSerialsPage />
          </RequirePermission>
        ),
      },
      {
        path: "invoices/:id/edit",
        element: (
          <RequirePermission permission="INVOICES.EDIT">
            <RequireMasterData lists={["customers", "products"]}>
              <EditInvoicePage />
            </RequireMasterData>
          </RequirePermission>
        ),
      },
      {
        path: "delivery-notes",
        element: (
          <RequirePermission permission="DELIVERY_NOTES.VIEW">
            <DeliveryNotesPage />
          </RequirePermission>
        ),
      },
      {
        path: "delivery-notes/:id",
        element: (
          <RequirePermission permission="DELIVERY_NOTES.VIEW">
            <DeliveryNotePage />
          </RequirePermission>
        ),
      },
      {
        path: "sales-overview",
        element: (
          <RequirePermission permission="SALES_OVERVIEW.VIEW">
            <SalesOverviewPage />
          </RequirePermission>
        ),
      },
      {
        path: "sales-overview/:id",
        element: (
          <RequirePermission permission="SALES_OVERVIEW.VIEW">
            <SalesOrderPage />
          </RequirePermission>
        ),
      },
      {
        path: "internal-requisitions",
        element: (
          <RequirePermission permission="INTERNAL_REQUISITIONS.VIEW">
            <InternalRequisitionsPage />
          </RequirePermission>
        ),
      },
      {
        path: "internal-requisitions/create",
        element: (
          <RequirePermission permission="INTERNAL_REQUISITIONS.CREATE">
            <RequireMasterData lists={["suppliers", "products"]}>
              <CreateInternalRequisitionPage />
            </RequireMasterData>
          </RequirePermission>
        ),
      },
      {
        path: "internal-requisitions/:id",
        element: (
          <RequirePermission permission="INTERNAL_REQUISITIONS.VIEW">
            <InternalRequisitionPage />
          </RequirePermission>
        ),
      },
      {
        path: "internal-requisitions/:id/edit",
        element: (
          <RequirePermission permission="INTERNAL_REQUISITIONS.EDIT">
            <RequireMasterData lists={["suppliers", "products"]}>
              <EditInternalRequisitionPage />
            </RequireMasterData>
          </RequirePermission>
        ),
      },
      {
        path: "purchase-orders",
        element: (
          <RequirePermission permission="PURCHASE_ORDERS.VIEW">
            <PurchaseOrdersPage />
          </RequirePermission>
        ),
      },
      {
        path: "purchase-orders/create",
        element: (
          <RequirePermission permission="PURCHASE_ORDERS.CREATE">
            <RequireMasterData lists={["suppliers", "products"]}>
              <CreatePurchaseOrderPage />
            </RequireMasterData>
          </RequirePermission>
        ),
      },
      {
        path: "purchase-orders/:id",
        element: (
          <RequirePermission permission="PURCHASE_ORDERS.VIEW">
            <PurchaseOrderPage />
          </RequirePermission>
        ),
      },
      {
        path: "purchase-orders/:id/edit",
        element: (
          <RequirePermission permission="PURCHASE_ORDERS.EDIT">
            <RequireMasterData lists={["suppliers", "products"]}>
              <EditPurchaseOrderPage />
            </RequireMasterData>
          </RequirePermission>
        ),
      },
      {
        path: "goods-received-notes",
        element: (
          <RequirePermission permission="GOODS_RECEIVED_NOTES.VIEW">
            <GoodsReceivedNotesPage />
          </RequirePermission>
        ),
      },
      {
        path: "goods-received-notes/:id",
        element: (
          <RequirePermission permission="GOODS_RECEIVED_NOTES.VIEW">
            <GoodsReceivedNotePage />
          </RequirePermission>
        ),
      },
      {
        path: "goods-received-notes/:id/deliveries/new",
        element: (
          <RequirePermission permission="GOODS_RECEIVED_NOTES.EDIT">
            <GoodsReceivedNoteDeliveryPage />
          </RequirePermission>
        ),
      },
      {
        path: "goods-received-notes/:id/deliveries/:deliveryNo/edit",
        element: (
          <RequirePermission permission="GOODS_RECEIVED_NOTES.EDIT">
            <GoodsReceivedNoteDeliveryPage />
          </RequirePermission>
        ),
      },
      {
        path: "goods-received-notes/:id/serials",
        element: (
          <RequirePermission permission="GOODS_RECEIVED_NOTES.ADD_SERIALS">
            <GoodsReceivedNoteSerialsPage />
          </RequirePermission>
        ),
      },
      {
        path: "stock-adjustments",
        element: (
          <RequirePermission permission={["STOCK_ADJUSTMENTS.VIEW", "PRODUCTS.ADJUST_STOCK"]}>
            <StockAdjustmentsPage />
          </RequirePermission>
        ),
      },
      {
        path: "stock-adjustments/:id",
        element: (
          <RequirePermission permission={["STOCK_ADJUSTMENTS.VIEW", "PRODUCTS.ADJUST_STOCK"]}>
            <StockAdjustmentPage />
          </RequirePermission>
        ),
      },
      {
        path: "stock-transfers",
        element: (
          <RequirePermission permission="STOCK_TRANSFERS.VIEW">
            <StockTransfersPage />
          </RequirePermission>
        ),
      },
      {
        path: "stock-transfers/create",
        element: (
          <RequirePermission permission="STOCK_TRANSFERS.CREATE">
            <RequireMasterData lists={["products"]}>
              <CreateStockTransferPage />
            </RequireMasterData>
          </RequirePermission>
        ),
      },
      {
        path: "stock-transfers/:id",
        element: (
          <RequirePermission permission="STOCK_TRANSFERS.VIEW">
            <StockTransferPage />
          </RequirePermission>
        ),
      },
      {
        path: "stock-transfers/:id/edit",
        element: (
          <RequirePermission permission="STOCK_TRANSFERS.EDIT">
            <RequireMasterData lists={["products"]}>
              <EditStockTransferPage />
            </RequireMasterData>
          </RequirePermission>
        ),
      },
      {
        path: "stock-transfers/:id/send",
        element: (
          <RequirePermission permission="STOCK_TRANSFERS.SEND">
            <StockTransferShipmentPage />
          </RequirePermission>
        ),
      },
      {
        path: "stock-transfers/:id/receive",
        element: (
          <RequirePermission permission="STOCK_TRANSFERS.RECEIVE">
            <StockTransferReceiptPage />
          </RequirePermission>
        ),
      },
      {
        path: "repair-received-notes",
        element: (
          <RequirePermission permission="REPAIR_RECEIVED_NOTES.VIEW">
            <RepairReceivedNotesPage />
          </RequirePermission>
        ),
      },
      {
        path: "repair-received-notes/create",
        element: (
          <RequirePermission permission="REPAIR_RECEIVED_NOTES.CREATE">
            <RequireMasterData lists={["customers", "products"]}>
              <CreateRepairReceivedNotePage />
            </RequireMasterData>
          </RequirePermission>
        ),
      },
      {
        path: "repair-received-notes/:id",
        element: (
          <RequirePermission permission="REPAIR_RECEIVED_NOTES.VIEW">
            <RepairReceivedNotePage />
          </RequirePermission>
        ),
      },
      {
        path: "repair-received-notes/:id/edit",
        element: (
          <RequirePermission permission="REPAIR_RECEIVED_NOTES.EDIT">
            <RequireMasterData lists={["customers", "products"]}>
              <EditRepairReceivedNotePage />
            </RequireMasterData>
          </RequirePermission>
        ),
      },
      {
        path: "repairs",
        element: (
          <RequirePermission permission="REPAIRS.VIEW">
            <RepairsPage />
          </RequirePermission>
        ),
      },
      {
        path: "repairs/create",
        element: (
          <RequirePermission permission="REPAIRS.CREATE">
            <RequireMasterData lists={["products"]}>
              <CreateRepairPage />
            </RequireMasterData>
          </RequirePermission>
        ),
      },
      {
        path: "repairs/:id",
        element: (
          <RequirePermission permission="REPAIRS.VIEW">
            <RepairPage />
          </RequirePermission>
        ),
      },
      {
        path: "repairs/:id/edit",
        element: (
          <RequirePermission permission="REPAIRS.EDIT">
            <RequireMasterData lists={["products"]}>
              <EditRepairPage />
            </RequireMasterData>
          </RequirePermission>
        ),
      },
      {
        path: "repair-invoices",
        element: (
          <RequirePermission permission="REPAIR_INVOICES.VIEW">
            <RepairInvoicesPage />
          </RequirePermission>
        ),
      },
      {
        path: "repair-invoices/create",
        element: (
          <RequirePermission permission="REPAIR_INVOICES.CREATE">
            <RequireMasterData lists={["customers", "products"]}>
              <CreateRepairInvoicePage />
            </RequireMasterData>
          </RequirePermission>
        ),
      },
      {
        path: "repair-invoices/:id",
        element: (
          <RequirePermission permission="REPAIR_INVOICES.VIEW">
            <RepairInvoicePage />
          </RequirePermission>
        ),
      },
      {
        path: "repair-invoices/:id/edit",
        element: (
          <RequirePermission permission="REPAIR_INVOICES.EDIT">
            <RequireMasterData lists={["customers"]}>
              <EditRepairInvoicePage />
            </RequireMasterData>
          </RequirePermission>
        ),
      },
      {
        path: "troubleshoots",
        element: (
          <RequirePermission permission="TROUBLESHOOTS.VIEW">
            <TroubleshootsPage />
          </RequirePermission>
        ),
      },
      {
        path: "troubleshoots/create",
        element: (
          <RequirePermission permission="TROUBLESHOOTS.CREATE">
            <RequireMasterData lists={["customers", "products"]}>
              <CreateTroubleshootPage />
            </RequireMasterData>
          </RequirePermission>
        ),
      },
      {
        path: "troubleshoots/:id",
        element: (
          <RequirePermission permission="TROUBLESHOOTS.VIEW">
            <TroubleshootPage />
          </RequirePermission>
        ),
      },
      {
        path: "troubleshoots/:id/edit",
        element: (
          <RequirePermission permission="TROUBLESHOOTS.EDIT">
            <RequireMasterData lists={["customers", "products"]}>
              <EditTroubleshootPage />
            </RequireMasterData>
          </RequirePermission>
        ),
      },
      {
        path: "troubleshoots/:id/email",
        element: (
          <RequirePermission permission="TROUBLESHOOTS.SEND_EMAIL">
            <TroubleshootEmailPage />
          </RequirePermission>
        ),
      },
      {
        path: "warranty-invoices",
        element: (
          <RequirePermission permission="WARRANTY_INVOICES.VIEW">
            <WarrantyInvoicesPage />
          </RequirePermission>
        ),
      },
      {
        path: "warranty-invoices/create",
        element: (
          <RequirePermission permission="WARRANTY_INVOICES.CREATE">
            <RequireMasterData lists={["customers", "products"]}>
              <CreateWarrantyInvoicePage />
            </RequireMasterData>
          </RequirePermission>
        ),
      },
      {
        path: "warranty-invoices/:id",
        element: (
          <RequirePermission permission="WARRANTY_INVOICES.VIEW">
            <WarrantyInvoicePage />
          </RequirePermission>
        ),
      },
      {
        path: "warranty-invoices/:id/serials",
        element: (
          <RequirePermission permission="WARRANTY_INVOICES.ADD_SERIALS">
            <WarrantyInvoiceSerialsPage />
          </RequirePermission>
        ),
      },
      {
        path: "warranty-invoices/:id/edit",
        element: (
          <RequirePermission permission="WARRANTY_INVOICES.EDIT">
            <RequireMasterData lists={["customers", "products"]}>
              <EditWarrantyInvoicePage />
            </RequireMasterData>
          </RequirePermission>
        ),
      },
      {
        path: "purchase-overview",
        element: (
          <RequirePermission permission="PURCHASE_OVERVIEW.VIEW">
            <PurchaseOverviewPage />
          </RequirePermission>
        ),
      },
      {
        path: "purchase-overview/:id",
        element: (
          <RequirePermission permission="PURCHASE_OVERVIEW.VIEW">
            <ProcurementOrderPage />
          </RequirePermission>
        ),
      },
      {
        path: "reports",
        element: (
          <RequirePermission permission="REPORTS.VIEW">
            <ReportPage />
          </RequirePermission>
        ),
      },
      {
        path: "reports/invoices",
        element: (
          <RequirePermission permission="INVOICE_REPORT.VIEW">
            <InvoiceReportPage />
          </RequirePermission>
        ),
      },
      {
        path: "reports/quotations",
        element: (
          <RequirePermission permission="QUOTATION_REPORT.VIEW">
            <QuotationReportPage />
          </RequirePermission>
        ),
      },
      {
        path: "reports/items",
        element: (
          <RequirePermission permission="ITEM_REPORT.VIEW">
            <ItemReportPage />
          </RequirePermission>
        ),
      },
      {
        path: "summaries/sales",
        element: (
          <RequirePermission permission="SALES_SUMMARY.VIEW">
            <SalesSummaryPage />
          </RequirePermission>
        ),
      },
      {
        path: "admin",
        element: (
          <RequirePermission permission={adminPermissions}>
            <AdminPage />
          </RequirePermission>
        ),
      },
      {
        path: "admin/users/:id/edit",
        element: (
          <RequirePermission permission="USERS.EDIT">
            <EditUserPage />
          </RequirePermission>
        ),
      },
      {
        path: "admin/roles/:id/edit",
        element: (
          <RequirePermission permission="ROLES.EDIT">
            <EditRolePage />
          </RequirePermission>
        ),
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
])
