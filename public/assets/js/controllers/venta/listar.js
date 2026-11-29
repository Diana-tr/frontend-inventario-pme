/**
 * ============================================================
 * Inventario PME
 * Sale List Controller (Ventas)
 * ============================================================
 */

import VentaService from "../../services/venta_service.js";
import SecurityManager from "../../core/security.js";
import NotificationService from "../../core/notification.js";
import DocumentTemplateRenderer from "../../utils/DocumentTemplateRenderer.js";
import { formatCurrency, renderInvoiceItems } from "../../utils/invoice_utils.js";
import { viewInvoice, printInvoice } from "../../utils/InvoiceActions.js";
import DataTableHelper from "../../utils/DataTableHelper.js";

const VentaListController = (() => {
  const TABLE_BODY_ID = "tablaVentasBody";
  const TABLE_ID = "tbl_Ventas";
  const DETAIL_MODAL_ID = "modalDetalleVenta";

  // Filtros superiores
  const FILTER_SALE_NUMBER_ID = "filtro_numero_venta";
  const FILTER_CUSTOMER_ID = "filtro_cliente_venta";
  const FILTER_DATE_ID = "filtro_fecha_venta";
  const FILTER_SUBTOTAL_ID = "filtro_subtotal_venta";
  const FILTER_TOTAL_ID = "filtro_total_venta";
  const FILTER_STATUS_ID = "filtro_estado_venta";
  const BTN_APPLY_FILTERS_ID = "btn_aplicar_filtros_ventas";
  const BTN_CLEAR_FILTERS_ID = "btn_limpiar_filtros_ventas";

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
      saleNumber: $(`#${FILTER_SALE_NUMBER_ID}`).val()?.trim() || "",
      customer: $(`#${FILTER_CUSTOMER_ID}`).val()?.trim() || "",
      date: $(`#${FILTER_DATE_ID}`).val()?.trim() || "",
      subtotal: $(`#${FILTER_SUBTOTAL_ID}`).val()?.trim() || "",
      total: $(`#${FILTER_TOTAL_ID}`).val()?.trim() || "",
      status: $(`#${FILTER_STATUS_ID}`).val() || "",
    };
  }

  function applyClientFilters(ventas, filters) {
    return ventas.filter((venta) => {
      if (filters.saleNumber) {
        const cleanQuery = filters.saleNumber.replace(/^#/, "").toLowerCase();
        const saleNumText = String(venta.sale_number || venta.id_sale || "").toLowerCase();
        if (!saleNumText.includes(cleanQuery)) {
          return false;
        }
      }

      if (filters.customer) {
        const customerText = String(venta.customer_name || "").toLowerCase();
        if (!customerText.includes(filters.customer.toLowerCase())) {
          return false;
        }
      }

      if (filters.date) {
        const saleDate = formatDateInputValue(venta.sale_date || venta.created_at);
        if (saleDate !== filters.date) {
          return false;
        }
      }

      if (filters.subtotal) {
        const subRaw = String(venta.subtotal ?? "").toLowerCase();
        const subFormatted = String(formatCurrency(venta.subtotal) || "").toLowerCase();
        const q = filters.subtotal.toLowerCase();
        if (!subRaw.includes(q) && !subFormatted.includes(q)) {
          return false;
        }
      }

      if (filters.total) {
        const totRaw = String(venta.total ?? "").toLowerCase();
        const totFormatted = String(formatCurrency(venta.total) || "").toLowerCase();
        const q = filters.total.toLowerCase();
        if (!totRaw.includes(q) && !totFormatted.includes(q)) {
          return false;
        }
      }

      if (filters.status) {
        if (venta.status !== filters.status) {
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
        '<span class="badge badge-secondary px-3 py-2" style="border-radius:20px;font-size:0.75rem">Borrador</span>',
      PENDING:
        '<span class="badge badge-warning px-3 py-2" style="border-radius:20px;font-size:0.75rem">Pendiente</span>',
      COMPLETED:
        '<span class="badge badge-success px-3 py-2" style="border-radius:20px;font-size:0.75rem">Completada</span>',
      CANCELLED:
        '<span class="badge badge-danger px-3 py-2" style="border-radius:20px;font-size:0.75rem">Cancelada</span>',
    };
    return (
      badges[status] ||
      `<span class="badge badge-dark px-3 py-2" style="border-radius:20px;font-size:0.75rem">${status}</span>`
    );
  }

  // ───────────────────────────────────────────
  // Manejo del Modal de Detalles
  // ───────────────────────────────────────────

  function setupViewDetailsListener() {
    $(`#${TABLE_ID}`)
      .off("click", ".btn-view-sale")
      .on("click", ".btn-view-sale", async function () {
        const ventaId = $(this).data("saleId");

        if (!ventaId) return;

        $("#sale_modal_loader").show();
        $("#sale_modal_content").hide();
        $("#sale_action_buttons").empty(); // Limpiar botones
        $(`#${DETAIL_MODAL_ID}`).modal("show");

        try {
          const response = await VentaService.obtenerVentaPorId(ventaId);

          if (response && response.success && response.data) {
            const venta = response.data;
            const customer = venta.customer_obj || venta.customer || {};

            $("#detail_sale_id").text(venta.id_sale);
            $("#detail_sale_number").text(venta.sale_number || "N/A");
            $("#detail_issue_date").text(
              formatDate(venta.sale_date || venta.created_at),
            );
            $("#detail_notes").text(venta.notes || "Sin observaciones");
            $("#detail_status_badge").html(getStatusBadge(venta.status));

            $("#detail_customer_name").text(
              venta.customer_name ||
                customer.business_name ||
                `${customer.first_name || ""} ${customer.last_name || ""}`.trim() ||
                "N/A",
            );
            $("#detail_customer_document").text(
              `${customer.document_type || ""} ${venta.customer_document || customer.document_number || ""}`,
            );
            $("#detail_customer_email").text(customer.email || "N/A");
            $("#detail_customer_phone").text(
              customer.mobile || customer.phone || "N/A",
            );

            $("#detail_subtotal").text(formatCurrency(venta.subtotal));
            $("#detail_total").text(formatCurrency(venta.total));

            // Cargar productos
            const tbody = $("#detail_products_body");
            tbody.empty();
            if (venta.details && venta.details.length > 0) {
              venta.details.forEach((item) => {
                const tr = `
                  <tr>
                    <td>${item.product_code || item.code || ""}</td>
                    <td>${item.product_name || item.name || "Producto desconocido"}</td>
                    <td>${item.quantity}</td>
                    <td>${formatCurrency(item.unit_price)}</td>
                    <td>${formatCurrency(item.subtotal)}</td>
                  </tr>
                `;
                tbody.append(tr);
              });
            } else {
              tbody.append(
                '<tr><td colspan="5" class="text-center text-muted">No hay productos en esta venta.</td></tr>',
              );
            }

            // Información de factura
            const invoiceSection = $("#detail_invoice_section");
            invoiceSection.empty();
            if (venta.invoices_summary && venta.invoices_summary.length > 0) {
              const invoice = venta.invoices_summary[0];
              invoiceSection.html(`
                <div class="alert alert-info py-2 px-3 mb-0" style="font-size: 0.9rem;">
                  <i class="fas fa-file-invoice mr-2"></i> Factura <strong>${invoice.invoice_number}</strong> 
                  <span class="badge badge-light ml-2">${invoice.status}</span>
                  <div class="mt-2">
                    <button type="button" class="btn btn-sm btn-info btn-view-invoice" data-id="${invoice.id}">
                        <i class="fas fa-eye mr-1"></i> Ver factura
                    </button>
                    <button type="button" class="btn btn-sm btn-outline-info btn-print-invoice ml-1" data-id="${invoice.id}">
                        <i class="fas fa-print mr-1"></i> Imprimir
                    </button>
                  </div>
                </div>
              `);
            } else {
              invoiceSection.html(`
                <p class="text-muted small mb-0"><i class="fas fa-exclamation-circle mr-1"></i> No hay factura asociada.</p>
              `);
            }

            // Inyectar botones de acción según el estado
            injectActionButtons(venta);

            $("#sale_modal_loader").hide();
            $("#sale_modal_content").fadeIn();

            // Re-procesar permisos de los botones inyectados
            SecurityManager.processDomPermissions();
          } else {
            throw new Error("Respuesta inválida al consultar la venta.");
          }
        } catch (error) {
          console.error("[VENTAS] Error al obtener detalles:", error);
          $(`#${DETAIL_MODAL_ID}`).modal("hide");
          NotificationService.toastError(
            "No se pudo cargar la información de la venta.",
          );
        }
      });
  }

  function injectActionButtons(venta) {
    const container = $("#sale_action_buttons");
    container.empty();

    if (venta.status === "PENDING" || venta.status === "DRAFT") {
      container.append(`
        <button type="button" class="btn btn-success btn-sm btn-action-sale font-weight-bold" 
          data-action="complete" data-id="${venta.id_sale}" data-permission="sales.update" data-write-action="true">
          <i class="fas fa-check-circle mr-1"></i> Completar Venta
        </button>
        <button type="button" class="btn btn-danger btn-sm btn-action-sale font-weight-bold ml-2" 
          data-action="cancel" data-id="${venta.id_sale}" data-permission="sales.update" data-write-action="true">
          <i class="fas fa-times-circle mr-1"></i> Cancelar
        </button>
      `);
    }
  }

  function setupActionButtonsListener() {
    $(document)
      .off("click", ".btn-action-sale")
      .on("click", ".btn-action-sale", async function () {
        const action = $(this).data("action");
        const ventaId = $(this).data("id");

        const actionMap = {
          complete: {
            verb: "completar",
            method: VentaService.completarVenta,
            color: "success",
          },
          cancel: {
            verb: "cancelar",
            method: VentaService.cancelarVenta,
            color: "danger",
          },
        };

        const config = actionMap[action];
        if (!config) return;

        const result = await NotificationService.warning(
          `¿Deseas ${config.verb} la venta #${ventaId}?`,
          `Confirmar Acción`,
        );

        if (!result.isConfirmed) return;

        try {
          $(this)
            .prop("disabled", true)
            .html('<i class="fas fa-spinner fa-spin mr-1"></i>Procesando...');

          const response = await config.method(ventaId);
          if (response && response.success) {
            NotificationService.toastSuccess(
              `Venta #${ventaId} actualizada correctamente.`,
            );
            $(`#${DETAIL_MODAL_ID}`).modal("hide");
            loadVentas();
          } else {
            throw response;
          }
        } catch (error) {
          console.error(`[VENTAS] Error al ${config.verb}:`, error);
          const errorMsg = NotificationService.getApiErrorMessage(
            error,
            `Ocurrió un error al ${config.verb} la venta.`,
          );
          NotificationService.error(errorMsg);
        } finally {
          $(this).prop("disabled", false);
        }
      });

    $(document)
      .off("click", ".btn-view-invoice")
      .on("click", ".btn-view-invoice", async function (e) {
        e.preventDefault();
        const invoiceId = $(this).data("id");

        if (!invoiceId) return;

        // Restaurar el scroll al modal principal cuando se cierre el de factura
        $("#modalVisualizarFactura").off('hidden.bs.modal').on('hidden.bs.modal', function () {
            if ($(`#${DETAIL_MODAL_ID}`).is(':visible')) {
                $('body').addClass('modal-open');
            }
        });

        await viewInvoice(invoiceId, {
          fetchFn: VentaService.obtenerFacturaPorId,
          modalId: "modalVisualizarFactura"
        });
      });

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
    1: "id_sale",
    2: "customer__business_name",
    3: "sale_date",
    4: "subtotal",
    5: "total",
    6: "status",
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
      buttons: DataTableHelper.getExportButtons("sales", [1, 2, 3, 4, 5, 6]),
      language: DataTableHelper.LANGUAGE_ES,
      columnDefs: [
        { orderable: false, targets: [0, 7] },
        { className: "text-center", targets: [0, 6, 7] },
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
          };

          if (filters.saleNumber) params.sale_number = filters.saleNumber.replace(/^#/, "");
          if (filters.customer) params.customer = filters.customer;
          if (filters.date) params.date = filters.date;
          if (filters.subtotal) params.subtotal = filters.subtotal;
          if (filters.total) params.total = filters.total;
          if (filters.status) params.status = filters.status;

          const response = await VentaService.listarVentasPaginadas(params);

          if (response?.success && response.data) {
            const rawVentas = response.data.results || response.data || [];
            const hasActiveFilters = Boolean(
              filters.saleNumber
              || filters.customer
              || filters.date
              || filters.subtotal
              || filters.total
              || filters.status
            );

            const ventas = hasActiveFilters
              ? applyClientFilters(rawVentas, filters)
              : rawVentas;

            const totalRecords = hasActiveFilters
              ? ventas.length
              : (response.data.count || ventas.length || 0);

            const rows = ventas.map((venta, index) => {
              const customerName = venta.customer_name || "Desconocido";
              const actions = buildActionsHtml(venta);

              return [
                data.start + index + 1,
                `#${venta.id_sale}`,
                customerName,
                formatDate(venta.sale_date || venta.created_at),
                formatCurrency(venta.subtotal),
                formatCurrency(venta.total),
                getStatusBadge(venta.status),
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
          console.error("[VENTAS] Error server-side:", error);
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
        loadVentas();
      });

    $(`#${BTN_CLEAR_FILTERS_ID}`)
      .off("click")
      .on("click", function () {
        $(`#${FILTER_SALE_NUMBER_ID}`).val("");
        $(`#${FILTER_CUSTOMER_ID}`).val("");
        $(`#${FILTER_DATE_ID}`).val("");
        $(`#${FILTER_SUBTOTAL_ID}`).val("");
        $(`#${FILTER_TOTAL_ID}`).val("");
        $(`#${FILTER_STATUS_ID}`).val("");
        loadVentas();
      });

    $(`#${FILTER_SALE_NUMBER_ID}, #${FILTER_CUSTOMER_ID}, #${FILTER_SUBTOTAL_ID}, #${FILTER_TOTAL_ID}`)
      .off("keypress")
      .on("keypress", function (event) {
        if (event.which === 13) {
          event.preventDefault();
          loadVentas();
        }
      });
  }

  function buildActionsHtml(venta) {
    const ventaId = venta.id_sale ?? "";

    let cancelBtn = "";
    if (venta.status === "PENDING" || venta.status === "DRAFT") {
      cancelBtn = `
        <button type="button" class="btn btn-outline-danger btn-sm btn-action-sale"
                title="Cancelar venta" data-action="cancel" data-id="${ventaId}" data-permission="sales.update" data-write-action="true">
          <i class="fas fa-ban"></i>
        </button>
      `;
    }

    return `
      <div class="btn-group">
        <button type="button" class="btn btn-outline-info btn-sm btn-view-sale"
                title="Ver detalles" data-sale-id="${ventaId}" data-permission="sales.view">
          <i class="fas fa-eye"></i>
        </button>
        ${cancelBtn}
      </div>
    `;
  }

  function loadVentas() {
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

export default VentaListController;