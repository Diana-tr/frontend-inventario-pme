/**
 * ============================================================
 * Inventario PME
 * Sale Invoice List Controller (Facturas de Ventas)
 * ============================================================
 */

import VentaService from "../../services/venta_service.js";
import SecurityManager from "../../core/security.js";
import NotificationService from "../../core/notification.js";
import DocumentTemplateRenderer from "../../utils/DocumentTemplateRenderer.js";
import { formatCurrency, renderInvoiceItems } from "../../utils/invoice_utils.js";
import { viewInvoice, printInvoice } from "../../utils/InvoiceActions.js";
import DataTableHelper from "../../utils/DataTableHelper.js";

const FacturaVentaController = (() => {
  const TABLE_BODY_ID = "tablaFacturasVentasBody";
  const TABLE_ID = "tbl_FacturasVentas";
  const DETAIL_MODAL_ID = "modalVisualizarFacturaVenta";

  // Filtros superiores
  const FILTER_INVOICE_NUMBER_ID = "filtro_numero_factura";
  const FILTER_RELATED_SALE_ID = "filtro_venta_relacionada";
  const FILTER_ISSUE_DATE_ID = "filtro_fecha_factura";
  const FILTER_SUBTOTAL_ID = "filtro_subtotal_factura";
  const FILTER_TOTAL_ID = "filtro_total_factura";
  const FILTER_STATUS_ID = "filtro_estado_factura";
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
    return date.toLocaleString("es-ES", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  function formatDateInputValue(isoStr) {
    if (!isoStr) return "";
    const date = new Date(isoStr);
    if (Number.isNaN(date.getTime())) return "";
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function getCurrentFilters() {
    return {
      invoiceNumber: $(`#${FILTER_INVOICE_NUMBER_ID}`).val()?.trim() || "",
      relatedSale: $(`#${FILTER_RELATED_SALE_ID}`).val()?.trim() || "",
      issueDate: $(`#${FILTER_ISSUE_DATE_ID}`).val()?.trim() || "",
      subtotal: $(`#${FILTER_SUBTOTAL_ID}`).val()?.trim() || "",
      total: $(`#${FILTER_TOTAL_ID}`).val()?.trim() || "",
      status: $(`#${FILTER_STATUS_ID}`).val() || "",
    };
  }

  function applyClientFilters(facturas, filters) {
    return facturas.filter((factura) => {
      if (filters.invoiceNumber) {
        const invoiceText = String(factura.invoice_number || "").toLowerCase();
        if (!invoiceText.includes(filters.invoiceNumber.toLowerCase())) {
          return false;
        }
      }

      if (filters.relatedSale) {
        const cleanQuery = filters.relatedSale.replace(/^venta\s*#?/i, "").replace(/^#/, "").trim().toLowerCase();
        const saleIdText = String(factura.sale ?? "").toLowerCase();
        const saleLabelText = factura.sale ? `venta #${factura.sale}` : "";
        if (!saleIdText.includes(cleanQuery) && !saleLabelText.includes(filters.relatedSale.toLowerCase())) {
          return false;
        }
      }

      if (filters.issueDate) {
        const invoiceDate = formatDateInputValue(factura.issue_date);
        if (invoiceDate !== filters.issueDate) {
          return false;
        }
      }

      if (filters.subtotal) {
        const subRaw = String(factura.subtotal ?? "").toLowerCase();
        const subFormatted = String(formatCurrency(factura.subtotal) || "").toLowerCase();
        const q = filters.subtotal.toLowerCase();
        if (!subRaw.includes(q) && !subFormatted.includes(q)) {
          return false;
        }
      }

      if (filters.total) {
        const totRaw = String(factura.total ?? "").toLowerCase();
        const totFormatted = String(formatCurrency(factura.total) || "").toLowerCase();
        const q = filters.total.toLowerCase();
        if (!totRaw.includes(q) && !totFormatted.includes(q)) {
          return false;
        }
      }

      if (filters.status) {
        if (factura.status !== filters.status) {
          return false;
        }
      }

      return true;
    });
  }

  // formatCurrency se importa de invoice_utils.js

  function getStatusBadge(status) {
    const badges = {
      DRAFT:
        '<span class="badge badge-warning px-3 py-2" style="border-radius:20px;font-size:0.75rem">Borrador</span>',
      ISSUED:
        '<span class="badge badge-success px-3 py-2" style="border-radius:20px;font-size:0.75rem">Emitida</span>',
      CANCELLED:
        '<span class="badge badge-danger px-3 py-2" style="border-radius:20px;font-size:0.75rem">Anulada</span>',
    };
    return (
      badges[status] ||
      `<span class="badge badge-secondary px-3 py-2" style="border-radius:20px;font-size:0.75rem">${status}</span>`
    );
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

        await viewInvoice(invoiceId, {
          fetchFn: VentaService.obtenerFacturaPorId,
          modalId: DETAIL_MODAL_ID
        });
      });
  }

  function setupActionButtonsListener() {
    $(document)
      .off("click", ".btn-print-invoice, .btn-print-invoice-modal")
      .on(
        "click",
        ".btn-print-invoice, .btn-print-invoice-modal",
        async function (e) {
          e.preventDefault();
          const invoiceId = $(this).data("id");
          if (!invoiceId) return;

          await printInvoice(invoiceId, {
            fetchFn: VentaService.obtenerFacturaPorId,
            $btn: $(this)
          });
        },
      );
  }

  // ───────────────────────────────────────────
  // DataTable con paginación server-side
  // ───────────────────────────────────────────

  const COLUMN_ORDERING_MAP = {
    1: "sale",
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
      buttons: DataTableHelper.getExportButtons("sales", [0, 1, 2, 3, 4, 5]),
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
            document_type: "SALE_INVOICE",
          };

          if (filters.invoiceNumber) params.invoice_number = filters.invoiceNumber;
          if (filters.relatedSale) {
            params.sale = filters.relatedSale.replace(/^venta\s*#?/i, "").replace(/^#/, "").trim();
          }
          if (filters.issueDate) params.issue_date = filters.issueDate;
          if (filters.subtotal) params.subtotal = filters.subtotal;
          if (filters.total) params.total = filters.total;
          if (filters.status) params.status = filters.status;

          const response = await VentaService.listarFacturasPaginadas(params);

          if (response?.success && response.data) {
            const rawFacturas = response.data.results || [];
            const hasActiveFilters = Boolean(
              filters.invoiceNumber
              || filters.relatedSale
              || filters.issueDate
              || filters.subtotal
              || filters.total
              || filters.status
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
                factura.sale
                  ? `Venta #${factura.sale}`
                  : `<span class="text-muted">N/A</span>`,
                factura.issue_date ? formatDate(factura.issue_date) : "---",
                formatCurrency(factura.subtotal),
                `<strong>${formatCurrency(factura.total)}</strong>`,
                getStatusBadge(factura.status),
                actions,
              ];
            });

            callback({
              draw: data.draw,
              recordsTotal: hasActiveFilters
                ? (response.data.count || totalRecords)
                : totalRecords,
              recordsFiltered: totalRecords,
              data: rows,
            });

            SecurityManager.processDomPermissions();
          } else {
            callback({
              draw: data.draw,
              recordsTotal: 0,
              recordsFiltered: 0,
              data: [],
            });
          }
        } catch (error) {
          console.error("[FACTURAS VENTAS] Error server-side:", error);
          callback({
            draw: data.draw,
            recordsTotal: 0,
            recordsFiltered: 0,
            data: [],
          });
        }
      },
      drawCallback: function () {
        $(".dataTables_paginate > .pagination").addClass("pagination-sm");
      },
    });
  }

  function setupFiltersListener() {
    $(`#${BTN_APPLY_FILTERS_ID}`)
      .off("click")
      .on("click", function () {
        loadFacturas();
      });

    $(`#${BTN_CLEAR_FILTERS_ID}`)
      .off("click")
      .on("click", function () {
        $(`#${FILTER_INVOICE_NUMBER_ID}`).val("");
        $(`#${FILTER_RELATED_SALE_ID}`).val("");
        $(`#${FILTER_ISSUE_DATE_ID}`).val("");
        $(`#${FILTER_SUBTOTAL_ID}`).val("");
        $(`#${FILTER_TOTAL_ID}`).val("");
        $(`#${FILTER_STATUS_ID}`).val("");
        loadFacturas();
      });

    $(`#${FILTER_INVOICE_NUMBER_ID}, #${FILTER_RELATED_SALE_ID}, #${FILTER_SUBTOTAL_ID}, #${FILTER_TOTAL_ID}`)
      .off("keypress")
      .on("keypress", function (event) {
        if (event.which === 13) {
          event.preventDefault();
          loadFacturas();
        }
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

  function loadFacturas() {
    if (dataTableInstance) {
      dataTableInstance.ajax.reload(null, false);
    }
  }

  async function init() {
    const tbody = document.getElementById(TABLE_BODY_ID);
    if (!tbody) return;

    initDataTable();
    setupFiltersListener();
    setupViewDetailsListener();
    setupActionButtonsListener();
  }

  return Object.freeze({
    init,
  });
})();

export default FacturaVentaController;