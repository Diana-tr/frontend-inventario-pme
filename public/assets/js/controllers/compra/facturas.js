/**
 * ============================================================
 * Inventario PME
 * Purchase Invoices Controller (Facturas de Compras)
 * ============================================================
 */

import CompraService from "../../services/compra_service.js";
import SecurityManager from "../../core/security.js";
import NotificationService from "../../core/notification.js";
import InvoiceTemplateService from "../../services/invoice_template_service.js";
import DocumentTemplateRenderer from "../../utils/DocumentTemplateRenderer.js";
import { formatCurrency, renderInvoiceItems } from "../../utils/invoice_utils.js";
import DataTableHelper from "../../utils/DataTableHelper.js";

const FacturaCompraController = (() => {
  const TABLE_BODY_ID = "tablaFacturasBody";
  const TABLE_ID = "tbl_FacturasCompras";
  const DETAIL_MODAL_ID = "modalVisualizarFactura";

  // IDs de filtros superiores
  const FILTER_INVOICE_NUMBER_ID = "filtro_numero_factura";
  const FILTER_PURCHASE_ID = "filtro_compra_relacionada";
  const FILTER_DATE_ID = "filtro_fecha_emision";
  const FILTER_SUBTOTAL_ID = "filtro_subtotal";
  const FILTER_TOTAL_ID = "filtro_total";
  const FILTER_STATUS_ID = "filtro_estado";
  const BTN_APPLY_FILTERS_ID = "btn_aplicar_filtros_facturas";
  const BTN_CLEAR_FILTERS_ID = "btn_limpiar_filtros_facturas";

  function getTableBody() {
    const tbody = document.getElementById(TABLE_BODY_ID);
    if (!tbody) {
      throw new Error(`No se encontró #${TABLE_BODY_ID}.`);
    }
    return tbody;
  }

  function formatDate(isoStr) {
    if (!isoStr) return "N/A";
    const date = new Date(isoStr);
    if (Number.isNaN(date.getTime())) return String(isoStr);
    return date.toLocaleString("es-ES", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  function normalizeDateOnly(dateStr) {
    if (!dateStr) return "";
    const str = String(dateStr).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
      return str.slice(0, 10);
    }
    const parsed = new Date(str);
    if (Number.isNaN(parsed.getTime())) return str.toLowerCase();
    return parsed.toISOString().slice(0, 10);
  }

  function parseMoneyValue(val) {
    if (val === undefined || val === null || val === "") return NaN;
    if (typeof val === "number") return Number.isFinite(val) ? val : NaN;

    let str = String(val).trim().replace(/[^\d.,-]/g, "");
    if (!str) return NaN;

    if (str.includes(".") && str.includes(",")) {
      if (str.lastIndexOf(",") > str.lastIndexOf(".")) {
        str = str.replace(/\./g, "").replace(",", ".");
      } else {
        str = str.replace(/,/g, "");
      }
    } else if (str.includes(",")) {
      const parts = str.split(",");
      if (parts.length === 2 && parts[1].length <= 2) {
        str = str.replace(",", ".");
      } else {
        str = str.replace(/,/g, "");
      }
    } else if (str.includes(".")) {
      const parts = str.split(".");
      if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && !str.includes("e"))) {
        str = str.replace(/\./g, "");
      }
    }

    const num = Number(str);
    return Number.isFinite(num) ? num : NaN;
  }

  function matchesAmountFilter(rawFieldValue, filterInputValue) {
    if (!filterInputValue) return true;

    const targetNum = parseMoneyValue(filterInputValue);
    const actualNum = parseMoneyValue(rawFieldValue);

    if (!Number.isNaN(targetNum) && !Number.isNaN(actualNum)) {
      if (Math.abs(actualNum - targetNum) <= 0.009) {
        return true;
      }
    }

    const cleanFilter = String(filterInputValue).trim().toLowerCase();
    const actualRawStr = String(rawFieldValue ?? "").toLowerCase();
    const actualDigits = Number.isNaN(actualNum) ? actualRawStr : String(actualNum);

    return actualRawStr.includes(cleanFilter) || actualDigits.includes(cleanFilter);
  }

  function getCurrentFilters() {
    return {
      invoiceNumber: ($(`#${FILTER_INVOICE_NUMBER_ID}`).val() || "").trim(),
      purchase: ($(`#${FILTER_PURCHASE_ID}`).val() || "").trim(),
      issueDate: ($(`#${FILTER_DATE_ID}`).val() || "").trim(),
      subtotal: ($(`#${FILTER_SUBTOTAL_ID}`).val() || "").trim(),
      total: ($(`#${FILTER_TOTAL_ID}`).val() || "").trim(),
      status: ($(`#${FILTER_STATUS_ID}`).val() || "").trim(),
    };
  }

  function applyClientFilters(facturas, filters) {
    return facturas.filter((factura) => {
      if (filters.invoiceNumber) {
        const numFactura = String(factura.invoice_number ?? factura.number ?? "").toLowerCase();
        if (!numFactura.includes(filters.invoiceNumber.toLowerCase())) {
          return false;
        }
      }

      if (filters.purchase) {
        const q = filters.purchase.toLowerCase().replace(/^compra\s*#?/i, "").trim();
        const purchaseIdStr = String(factura.purchase ?? factura.purchase_id ?? "").toLowerCase();
        const purchaseLabelStr = `compra #${purchaseIdStr}`;
        if (!purchaseIdStr.includes(q) && !purchaseLabelStr.includes(filters.purchase.toLowerCase())) {
          return false;
        }
      }

      if (filters.issueDate) {
        const facturaDate = normalizeDateOnly(factura.issue_date ?? factura.created_at ?? "");
        if (facturaDate !== filters.issueDate) {
          return false;
        }
      }

      if (filters.subtotal !== "") {
        if (!matchesAmountFilter(factura.subtotal, filters.subtotal)) {
          return false;
        }
      }

      if (filters.total !== "") {
        if (!matchesAmountFilter(factura.total, filters.total)) {
          return false;
        }
      }

      if (filters.status) {
        const facturaStatus = String(factura.status ?? "").toUpperCase();
        if (facturaStatus !== filters.status.toUpperCase()) {
          return false;
        }
      }

      return true;
    });
  }

  function setupFiltersListener() {
    $(`#${BTN_APPLY_FILTERS_ID}`)
      .off("click")
      .on("click", function () {
        loadFacturas(true);
      });

    $(`#${FILTER_STATUS_ID}, #${FILTER_DATE_ID}`)
      .off("change")
      .on("change", function () {
        loadFacturas(true);
      });

    $(`#${FILTER_INVOICE_NUMBER_ID}, #${FILTER_PURCHASE_ID}, #${FILTER_SUBTOTAL_ID}, #${FILTER_TOTAL_ID}`)
      .off("keypress")
      .on("keypress", function (e) {
        if (e.which === 13) {
          e.preventDefault();
          loadFacturas(true);
        }
      });

    $(`#${BTN_CLEAR_FILTERS_ID}`)
      .off("click")
      .on("click", function () {
        $(`#${FILTER_INVOICE_NUMBER_ID}`).val("");
        $(`#${FILTER_PURCHASE_ID}`).val("");
        $(`#${FILTER_DATE_ID}`).val("");
        $(`#${FILTER_SUBTOTAL_ID}`).val("");
        $(`#${FILTER_TOTAL_ID}`).val("");
        $(`#${FILTER_STATUS_ID}`).val("");
        loadFacturas(true);
      });
  }

  function getStatusBadge(status) {
    const badges = {
      DRAFT: '<span class="badge badge-warning px-3 py-2" style="border-radius:20px;font-size:0.75rem">Borrador</span>',
      ISSUED: '<span class="badge badge-success px-3 py-2" style="border-radius:20px;font-size:0.75rem">Emitida</span>',
      CANCELLED: '<span class="badge badge-danger px-3 py-2" style="border-radius:20px;font-size:0.75rem">Anulada</span>'
    };
    return badges[status] || `<span class="badge badge-secondary px-3 py-2" style="border-radius:20px;font-size:0.75rem">${status}</span>`;
  }

  // ───────────────────────────────────────────
  // Manejo del Modal de Detalles de Factura
  // ───────────────────────────────────────────

  function setupViewDetailsListener() {
    $(`#${TABLE_ID}`)
      .off("click", ".btn-view-invoice")
      .on("click", ".btn-view-invoice", async function (e) {
        e.preventDefault();
        const invoiceId = $(this).data("id");

        if (!invoiceId) return;

        $("#factura_modal_loader").show();
        $("#factura_modal_content").hide();
        $(`#${DETAIL_MODAL_ID}`).modal("show");

        try {
          const response = await CompraService.obtenerFacturaPorId(invoiceId);

          if (response && response.success && response.data) {
            const factura = response.data;

            $("#factura_modal_number").text(factura.invoice_number);
            $("#factura_modal_date").text(factura.issue_date ? formatDate(factura.issue_date) : "N/A");
            $("#factura_modal_status").html(getStatusBadge(factura.status));
            $("#factura_modal_purchase").text(factura.purchase || "N/A");
            $("#factura_modal_notes").text(factura.notes || "Sin observaciones");
            $("#factura_modal_subtotal").text(formatCurrency(factura.subtotal));
            $("#factura_modal_total").text(formatCurrency(factura.total));

            if (typeof DocumentTemplateRenderer !== 'undefined') {
              const normalizedCompanyData = {
                name: factura.company_name_snapshot,
                tax_id: factura.company_tax_id_snapshot,
                address: factura.company_address_snapshot,
                phone: factura.company_phone_snapshot,
                email: factura.company_email_snapshot,
                city: factura.company_city_snapshot,
                receipt_footer: factura.company_receipt_footer_snapshot
              };

              const normalizedDocumentData = {
                document_number: factura.invoice_number,
                document_date: factura.issue_date || factura.created_at,
                customer_name: factura.supplier_name || "Proveedor",
                subtotal: factura.subtotal,
                discount: factura.discount,
                tax: factura.tax,
                total: factura.total,
                amount_received: factura.amount_received,
                change_amount: factura.change_amount,
                items: (factura.items || []).map(item => ({
                  product_name: item.product_name || item.product,
                  quantity: item.quantity,
                  unit_price: item.unit_price,
                  subtotal: item.subtotal
                }))
              };

              const renderer = new DocumentTemplateRenderer(factura.template, normalizedDocumentData, normalizedCompanyData);

              if (factura.template) {
                if (factura.template.body_content) {
                  $("#factura_modal_header_template").empty();
                  $("#factura_modal_footer_template").empty();
                  $("#factura_modal_items").closest('table').parent().html(renderer.render());
                } else {
                  $("#factura_modal_header_template").html(renderer._parseTemplate(factura.template.header_content || ""));
                  $("#factura_modal_footer_template").html(renderer._parseTemplate(factura.template.footer_content || ""));

                  renderInvoiceItems(factura.items, "#factura_modal_items");
                }
              }
            } else {
              console.warn("DocumentTemplateRenderer not found.");
            }

            $(".btn-print-invoice-modal").data("id", factura.id);

            $("#factura_modal_loader").hide();
            $("#factura_modal_content").fadeIn();
          } else {
            throw new Error("Respuesta inválida al consultar la factura.");
          }
        } catch (error) {
          console.error("[FACTURAS] Error al obtener detalles:", error);
          $(`#${DETAIL_MODAL_ID}`).modal("hide");
          NotificationService.toastError("No se pudo cargar el detalle de la factura.");
        }
      });
  }

  function setupActionButtonsListener() {
    $(document).off("click", ".btn-print-invoice, .btn-print-invoice-modal").on("click", ".btn-print-invoice, .btn-print-invoice-modal", async function (e) {
      e.preventDefault();
      const invoiceId = $(this).data("id");
      if (!invoiceId) return;

      try {
        const $btn = $(this);
        const originalHtml = $btn.html();
        $btn.prop("disabled", true).html('<i class="fas fa-spinner fa-spin mr-1"></i> Cargando...');

        const response = await CompraService.obtenerFacturaPorId(invoiceId);

        $btn.prop("disabled", false).html(originalHtml);

        if (response && response.success && response.data) {
          const factura = response.data;
          const template = factura.template;

          if (!template) {
            NotificationService.toastError("La factura no tiene una plantilla asociada.");
            return;
          }

          if (typeof DocumentTemplateRenderer !== 'undefined') {
            const normalizedCompanyData = {
              name: factura.company_name_snapshot,
              tax_id: factura.company_tax_id_snapshot,
              address: factura.company_address_snapshot,
              phone: factura.company_phone_snapshot,
              email: factura.company_email_snapshot,
              city: factura.company_city_snapshot,
              receipt_footer: factura.company_receipt_footer_snapshot
            };

            const normalizedDocumentData = {
              document_number: factura.invoice_number,
              document_date: factura.issue_date || factura.created_at,
              customer_name: factura.customer_name || "Proveedor",
              subtotal: factura.subtotal,
              discount: factura.discount,
              tax: factura.tax,
              total: factura.total,
              amount_received: factura.amount_received,
              change_amount: factura.change_amount,
              items: (factura.items || []).map(item => ({
                product_name: item.product_name || item.product,
                quantity: item.quantity,
                unit_price: item.unit_price,
                subtotal: item.subtotal
              }))
            };

            const renderer = new DocumentTemplateRenderer(template, normalizedDocumentData, normalizedCompanyData);
            const printHtml = renderer.renderForPrint("300px");

            let printIframe = document.getElementById("hidden-print-iframe");
            if (!printIframe) {
              printIframe = document.createElement("iframe");
              printIframe.id = "hidden-print-iframe";
              printIframe.style.position = "fixed";
              printIframe.style.right = "0";
              printIframe.style.bottom = "0";
              printIframe.style.width = "0";
              printIframe.style.height = "0";
              printIframe.style.border = "0";
              document.body.appendChild(printIframe);
            }

            const doc = printIframe.contentWindow.document;
            doc.open();
            doc.write(printHtml);
            doc.close();

            setTimeout(() => {
              printIframe.contentWindow.focus();
              printIframe.contentWindow.print();
            }, 250);
          }
        } else {
          NotificationService.toastError("No se pudo obtener la información de la factura.");
        }
      } catch (error) {
        console.error("Error al imprimir:", error);
        NotificationService.toastError("Error al generar la impresión.");
      }
    });
  }

  // ───────────────────────────────────────────
  // DataTable con paginación server-side
  // ───────────────────────────────────────────

  const COLUMN_ORDERING_MAP = {
    0: "invoice_number",
    1: "purchase",
    2: "issue_date",
    3: "subtotal",
    4: "total",
    5: "status",
  };

  let dataTableInstance = null;

  function initDataTable() {
    if (dataTableInstance) {
      dataTableInstance.destroy();
      dataTableInstance = null;
    }

    dataTableInstance = $(`#${TABLE_ID}`).DataTable({
      responsive: true,
      lengthChange: true,
      autoWidth: false,
      pageLength: 10,
      processing: true,
      serverSide: true,
      searchDelay: 500,
      dom: DataTableHelper.DEFAULT_DOM,
      buttons: DataTableHelper.getExportButtons("purchases", [0, 1, 2, 3, 4, 5]),
      language: DataTableHelper.LANGUAGE_ES,
      columnDefs: [
        { orderable: false, targets: [6] },
        { className: "text-center", targets: [5, 6] },
      ],
      ajax: async function (data, callback) {
        try {
          const page = Math.floor(data.start / data.length) + 1;
          const pageSize = data.length;
          const search = data.search?.value || "";
          const filters = getCurrentFilters();

          let ordering = "";
          if (data.order && data.order.length > 0) {
            const orderCol = data.order[0].column;
            const orderDir = data.order[0].dir;
            const field = COLUMN_ORDERING_MAP[orderCol];
            if (field) {
              ordering = orderDir === "desc" ? `-${field}` : field;
            }
          }

          const params = {
            page,
            page_size: pageSize,
            search,
            ordering,
            document_type: "PURCHASE_INVOICE",
          };

          if (filters.invoiceNumber) params.invoice_number = filters.invoiceNumber;
          if (filters.purchase) {
            const cleanPurchase = filters.purchase.replace(/^compra\s*#?/i, "").trim();
            if (cleanPurchase) params.purchase = cleanPurchase;
          }
          if (filters.issueDate) params.issue_date = filters.issueDate;
          if (filters.subtotal !== "") {
            const parsedSub = parseMoneyValue(filters.subtotal);
            if (!Number.isNaN(parsedSub)) params.subtotal = parsedSub;
          }
          if (filters.total !== "") {
            const parsedTot = parseMoneyValue(filters.total);
            if (!Number.isNaN(parsedTot)) params.total = parsedTot;
          }
          if (filters.status) params.status = filters.status;

          const response = await CompraService.listarFacturasPaginadas(params);

          if (response?.success && response.data) {
            const rawFacturas = response.data.results || [];
            const hasActiveFilters = Boolean(
              filters.invoiceNumber ||
              filters.purchase ||
              filters.issueDate ||
              filters.subtotal !== "" ||
              filters.total !== "" ||
              filters.status
            );

            const facturas = hasActiveFilters
              ? applyClientFilters(rawFacturas, filters)
              : rawFacturas;

            const totalRecords = hasActiveFilters
              ? facturas.length
              : (response.data.count || 0);

            const rows = facturas.map((factura) => {
              const actions = buildActionsHtml(factura);

              return [
                `<strong>${factura.invoice_number}</strong>`,
                factura.purchase ? `Compra #${factura.purchase}` : `<span class="text-muted">N/A</span>`,
                factura.issue_date ? formatDate(factura.issue_date) : "---",
                formatCurrency(factura.subtotal),
                `<strong>${formatCurrency(factura.total)}</strong>`,
                getStatusBadge(factura.status),
                actions,
              ];
            });

            callback({
              draw: data.draw,
              recordsTotal: hasActiveFilters ? (response.data.count || totalRecords) : totalRecords,
              recordsFiltered: totalRecords,
              data: rows,
            });

            SecurityManager.processDomPermissions();
          } else {
            callback({ draw: data.draw, recordsTotal: 0, recordsFiltered: 0, data: [] });
          }
        } catch (error) {
          console.error("[FACTURAS] Error server-side:", error);
          callback({ draw: data.draw, recordsTotal: 0, recordsFiltered: 0, data: [] });
        }
      },
      drawCallback: function () {
        $(".dataTables_paginate > .pagination").addClass("pagination-sm");
      },
    });
  }

  function buildActionsHtml(factura) {
    const facturaId = factura.id ?? "";

    return `
      <div class="btn-group btn-group-sm">
        <button type="button" class="btn btn-info btn-view-invoice" data-id="${facturaId}" title="Ver Factura">
            <i class="fas fa-eye"></i>
        </button>
        <button type="button" class="btn btn-secondary btn-print-invoice" data-id="${facturaId}" title="Imprimir Factura">
            <i class="fas fa-print"></i>
        </button>
      </div>
    `;
  }

  function loadFacturas(resetPaging = false) {
    if (dataTableInstance) {
      dataTableInstance.ajax.reload(null, resetPaging);
    }
  }

  async function init() {
    getTableBody();

    setupFiltersListener();
    initDataTable();
    setupViewDetailsListener();
    setupActionButtonsListener();
  }

  return Object.freeze({
    init,
  });
})();

export default FacturaCompraController;