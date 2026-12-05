/**
 * ============================================================
 * Inventario PME
 * Purchase List Controller (Compras)
 * ============================================================
 */

import CompraService from "../../services/compra_service.js";
import ProveedorService from "../../services/Proveedor_service.js";
import CajaService from "../../services/caja_service.js";
import SecurityManager from "../../core/security.js";
import NotificationService from "../../core/notification.js";
import DocumentTemplateRenderer from "../../utils/DocumentTemplateRenderer.js";
import { formatCurrency, renderInvoiceItems } from "../../utils/invoice_utils.js";
import DataTableHelper from "../../utils/DataTableHelper.js";

const CompraListController = (() => {
  const TABLE_BODY_ID = "tablaComprasBody";
  const TABLE_ID = "tbl_Compras";
  const DETAIL_MODAL_ID = "modalDetalleCompra";

  // IDs de filtros superiores
  const FILTER_NUMBER_ID = "filtro_numero_compra";
  const FILTER_SUPPLIER_ID = "filtro_proveedor";
  const FILTER_DATE_ID = "filtro_fecha";
  const FILTER_SUBTOTAL_ID = "filtro_subtotal";
  const FILTER_TOTAL_ID = "filtro_total";
  const FILTER_STATUS_ID = "filtro_estado";
  const BTN_APPLY_FILTERS_ID = "btn_aplicar_filtros_compras";
  const BTN_CLEAR_FILTERS_ID = "btn_limpiar_filtros_compras";

  let isCajaAbierta = false;
  let currentCashBalance = 0;

  async function checkCajaEstado(silent = false) {
    try {
      const response = await CajaService.obtenerSesionActual();
      if (response && (response.ok || response.success) && response.data) {
        isCajaAbierta = true;
        currentCashBalance = parseFloat(response.data.expected_balance || 0);
      } else {
        isCajaAbierta = false;
        currentCashBalance = 0;
      }
    } catch (err) {
      isCajaAbierta = false;
      currentCashBalance = 0;
    }

    if (!isCajaAbierta && !silent) {
      NotificationService.toastWarning(
        "No tienes una sesión de caja abierta. Solo podrás registrar pagos mediante Transferencia o Tarjeta.",
        7000
      );
    }
    return { isCajaAbierta, currentCashBalance };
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

  function getResolvedPaymentStatus(compra) {
    if (compra.payment_status) {
      return String(compra.payment_status).toUpperCase();
    }
    if (compra.is_fully_paid || parseFloat(compra.pending_balance ?? 1) <= 0) {
      return "PAID";
    }
    return "UNPAID";
  }

  // ───────────────────────────────────────────
  // Carga de Proveedores y Filtros de Compras
  // ───────────────────────────────────────────

  async function cargarProveedoresFiltro() {
    const select = $(`#${FILTER_SUPPLIER_ID}`);
    if (!select.length) return;

    select.empty();
    select.append(new Option("Todos los proveedores", "", true, true));

    try {
      const response = await ProveedorService.listarProveedoresPaginados({
        page: 1,
        page_size: 1000,
      });

      const proveedores = Array.isArray(response?.data)
        ? response.data
        : (response?.data?.results || []);

      proveedores.forEach((prov) => {
        const id = prov.id_supplier ?? prov.id ?? "";
        if (!id) return;
        const label =
          prov.business_name ||
          `${prov.first_name || ""} ${prov.last_name || ""}`.trim() ||
          `Proveedor #${id}`;
        select.append(new Option(label, String(id), false, false));
      });
    } catch (error) {
      console.error("[COMPRAS] Error al cargar proveedores para el filtro:", error);
    }

    if ($.fn.select2) {
      if (select.hasClass("select2-hidden-accessible")) {
        select.select2("destroy");
      }
      select.select2({
        theme: "bootstrap4",
        width: "100%",
        placeholder: "Todos los proveedores",
        allowClear: true,
      });
    }
  }

  function getCurrentFilters() {
    return {
      purchaseNumber: ($(`#${FILTER_NUMBER_ID}`).val() || "").trim(),
      supplierId: ($(`#${FILTER_SUPPLIER_ID}`).val() || "").trim(),
      date: ($(`#${FILTER_DATE_ID}`).val() || "").trim(),
      subtotal: ($(`#${FILTER_SUBTOTAL_ID}`).val() || "").trim(),
      total: ($(`#${FILTER_TOTAL_ID}`).val() || "").trim(),
      status: ($(`#${FILTER_STATUS_ID}`).val() || "").trim(),
    };
  }

  function applyClientFilters(purchases, filters) {
    return purchases.filter((compra) => {
      const idStr = String(compra.id_purchase ?? compra.id ?? "");
      const numCompraStr = String(
        compra.purchase_number ?? compra.number ?? compra.code ?? `#${idStr}`
      ).toLowerCase();

      if (filters.purchaseNumber) {
        const q = filters.purchaseNumber.toLowerCase();
        if (!numCompraStr.includes(q) && !idStr.toLowerCase().includes(q)) {
          return false;
        }
      }

      if (filters.supplierId) {
        const supplierId = String(
          compra.supplier_id ?? compra.supplier?.id_supplier ?? compra.supplier?.id ?? compra.supplier ?? ""
        );
        if (supplierId !== filters.supplierId) {
          return false;
        }
      }

      if (filters.date) {
        const compraDate = normalizeDateOnly(compra.issue_date ?? compra.date ?? compra.created_at ?? "");
        if (compraDate !== filters.date) {
          return false;
        }
      }

      if (filters.subtotal !== "") {
        if (!matchesAmountFilter(compra.subtotal, filters.subtotal)) {
          return false;
        }
      }

      if (filters.total !== "") {
        if (!matchesAmountFilter(compra.total, filters.total)) {
          return false;
        }
      }

      if (filters.status) {
        const selectedStatus = filters.status.toUpperCase();
        const compraStatus = String(compra.status ?? compra.state ?? "").toUpperCase();
        const paymentStatus = getResolvedPaymentStatus(compra);

        if (selectedStatus === "PAID") {
          if (paymentStatus !== "PAID") return false;
        } else if (selectedStatus === "UNPAID") {
          if (paymentStatus !== "UNPAID") return false;
        } else if (selectedStatus === "COMPLETED") {
          if (compraStatus !== "COMPLETED") return false;
        }
      }

      return true;
    });
  }

  function setupFiltersListener() {
    $(`#${BTN_APPLY_FILTERS_ID}`)
      .off("click")
      .on("click", function () {
        loadCompras(true);
      });

    $(`#${FILTER_SUPPLIER_ID}, #${FILTER_STATUS_ID}, #${FILTER_DATE_ID}`)
      .off("change")
      .on("change", function () {
        loadCompras(true);
      });

    $(`#${FILTER_NUMBER_ID}, #${FILTER_SUBTOTAL_ID}, #${FILTER_TOTAL_ID}`)
      .off("keypress")
      .on("keypress", function (e) {
        if (e.which === 13) {
          e.preventDefault();
          loadCompras(true);
        }
      });

    $(`#${BTN_CLEAR_FILTERS_ID}`)
      .off("click")
      .on("click", function () {
        $(`#${FILTER_NUMBER_ID}`).val("");
        $(`#${FILTER_SUPPLIER_ID}`).val("").trigger("change");
        $(`#${FILTER_DATE_ID}`).val("");
        $(`#${FILTER_SUBTOTAL_ID}`).val("");
        $(`#${FILTER_TOTAL_ID}`).val("");
        $(`#${FILTER_STATUS_ID}`).val("");
        loadCompras(true);
      });
  }

  function getStatusBadge(status) {
    const badges = {
      DRAFT: '<span class="badge badge-secondary px-3 py-2" style="border-radius:20px;font-size:0.75rem">Borrador</span>',
      PENDING: '<span class="badge badge-warning px-3 py-2" style="border-radius:20px;font-size:0.75rem">Pendiente</span>',
      RECEIVED: '<span class="badge badge-info px-3 py-2" style="border-radius:20px;font-size:0.75rem">Recibida</span>',
      COMPLETED: '<span class="badge badge-success px-3 py-2" style="border-radius:20px;font-size:0.75rem">Completada</span>',
      CANCELLED: '<span class="badge badge-danger px-3 py-2" style="border-radius:20px;font-size:0.75rem">Cancelada</span>'
    };
    return badges[status] || `<span class="badge badge-dark px-3 py-2" style="border-radius:20px;font-size:0.75rem">${status}</span>`;
  }

  function getPaymentStatusBadge(status) {
    const badges = {
      PAID: '<span class="badge badge-success px-3 py-1 font-weight-bold" style="border-radius:20px;font-size:0.75rem"><i class="fas fa-check-circle mr-1"></i>Pagada</span>',
      PARTIAL: '<span class="badge badge-warning px-3 py-1 font-weight-bold" style="border-radius:20px;font-size:0.75rem"><i class="fas fa-adjust mr-1"></i>Pago Parcial</span>',
      UNPAID: '<span class="badge badge-danger px-3 py-1 font-weight-bold" style="border-radius:20px;font-size:0.75rem"><i class="fas fa-clock mr-1"></i>Por Pagar</span>'
    };
    return badges[status] || `<span class="badge badge-secondary px-3 py-1 font-weight-bold" style="border-radius:20px;font-size:0.75rem">${status || 'Por Pagar'}</span>`;
  }

  // ───────────────────────────────────────────
  // Manejo del Modal de Detalles
  // ───────────────────────────────────────────

  function setupViewDetailsListener() {
    $(`#${TABLE_ID}`)
      .off("click", ".btn-view-purchase")
      .on("click", ".btn-view-purchase", async function () {
        const compraId = $(this).data("purchaseId");

        if (!compraId) return;

        $("#purchase_modal_loader").show();
        $("#purchase_modal_content").hide();
        $("#purchase_action_buttons").empty();
        $(`#${DETAIL_MODAL_ID}`).modal("show");

        try {
          const response = await CompraService.obtenerCompraPorId(compraId);

          if (response && response.success && response.data) {
            const compra = response.data;
            const supplier = compra.supplier || {};

            $("#detail_purchase_id").text(compra.id_purchase);
            $("#detail_issue_date").text(compra.issue_date || "N/A");
            $("#detail_notes").text(compra.notes || "Sin observaciones");
            $("#detail_status_badge").html(getStatusBadge(compra.status));

            $("#detail_supplier_name").text(supplier.business_name || `${supplier.first_name || ''} ${supplier.last_name || ''}`.trim() || "N/A");
            $("#detail_supplier_document").text(`${supplier.document_type || ''} ${supplier.document_number || ''}`);
            $("#detail_supplier_email").text(supplier.email || "N/A");
            $("#detail_supplier_phone").text(supplier.mobile || supplier.phone || "N/A");

            $("#detail_subtotal").text(formatCurrency(compra.subtotal));
            $("#detail_total").text(formatCurrency(compra.total));
            $("#detail_total_paid").text(formatCurrency(compra.total_paid || 0));
            $("#detail_pending_balance").text(formatCurrency(compra.pending_balance || 0));
            $("#detail_payment_badge").html(getPaymentStatusBadge(getResolvedPaymentStatus(compra)));

            const tbody = $("#detail_products_body");
            tbody.empty();
            if (compra.details && compra.details.length > 0) {
              compra.details.forEach(item => {
                const tr = `
                  <tr>
                    <td>${item.product_code || ''}</td>
                    <td>${item.product_name || 'Producto desconocido'}</td>
                    <td>${item.quantity}</td>
                    <td>${formatCurrency(item.unit_price)}</td>
                    <td>${formatCurrency(item.subtotal)}</td>
                  </tr>
                `;
                tbody.append(tr);
              });
            } else {
              tbody.append('<tr><td colspan="5" class="text-center text-muted">No hay productos en esta compra.</td></tr>');
            }

            const invoiceSection = $("#detail_invoice_section");
            invoiceSection.empty();
            if (compra.invoices_summary && compra.invoices_summary.length > 0) {
              const invoice = compra.invoices_summary[0];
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

            injectActionButtons(compra);

            $("#purchase_modal_loader").hide();
            $("#purchase_modal_content").fadeIn();

            SecurityManager.processDomPermissions();
          } else {
            throw new Error("Respuesta inválida al consultar la compra.");
          }
        } catch (error) {
          console.error("[COMPRAS] Error al obtener detalles:", error);
          $(`#${DETAIL_MODAL_ID}`).modal("hide");
          NotificationService.toastError("No se pudo cargar la información de la compra.");
        }
      });
  }

  function injectActionButtons(compra) {
    const container = $("#purchase_action_buttons");
    container.empty();

    if (compra.status === "DRAFT") {
      container.append(`
        <button type="button" class="btn btn-warning btn-sm btn-action-purchase font-weight-bold" 
          data-action="confirm" data-id="${compra.id_purchase}" data-permission="purchases.update">
          <i class="fas fa-check-circle mr-1"></i> Confirmar Compra
        </button>
        <button type="button" class="btn btn-danger btn-sm btn-action-purchase font-weight-bold ml-2" 
          data-action="cancel" data-id="${compra.id_purchase}" data-permission="purchases.update">
          <i class="fas fa-times-circle mr-1"></i> Cancelar
        </button>
      `);
    } else if (compra.status === "PENDING") {
      container.append(`
        <button type="button" class="btn btn-info btn-sm btn-action-purchase font-weight-bold" 
          data-action="receive" data-id="${compra.id_purchase}" data-permission="purchases.update">
          <i class="fas fa-box-open mr-1"></i> Recibir Mercancía (Actualizar Stock)
        </button>
        <button type="button" class="btn btn-danger btn-sm btn-action-purchase font-weight-bold ml-2" 
          data-action="cancel" data-id="${compra.id_purchase}" data-permission="purchases.update">
          <i class="fas fa-times-circle mr-1"></i> Cancelar
        </button>
      `);
    } else if (compra.status === "RECEIVED") {
      container.append(`
        <button type="button" class="btn btn-success btn-sm btn-action-purchase font-weight-bold" 
          data-action="complete" data-id="${compra.id_purchase}" data-permission="purchases.update">
          <i class="fas fa-flag-checkered mr-1"></i> Marcar Completada
        </button>
      `);
    }

    if (compra.status !== "DRAFT" && compra.status !== "CANCELLED") {
      const isFullyPaid = compra.is_fully_paid || parseFloat(compra.pending_balance || 0) <= 0;
      const hasPayments = parseFloat(compra.total_paid || 0) > 0 || (compra.payments_summary && compra.payments_summary.length > 0);

      if (isFullyPaid) {
        container.append(`
          <span class="badge badge-success px-3 py-2 font-weight-bold ml-2 shadow-sm" style="font-size: 0.88rem; border-radius: 8px;">
            <i class="fas fa-check-double mr-1"></i> Pagado Totalmente
          </span>
        `);
        if (hasPayments) {
          container.append(`
            <button type="button" class="btn btn-outline-info btn-sm btn-view-purchase-payments font-weight-bold ml-2" 
              data-id="${compra.id_purchase}">
              <i class="fas fa-receipt mr-1"></i> Ver Pagos (${compra.payments_summary?.length || ''})
            </button>
          `);
        }
      } else {
        const pendingAmount = parseFloat(compra.pending_balance || compra.total || 0);
        const buttonLabel = parseFloat(compra.total_paid || 0) > 0 
          ? `Pagar Saldo ($${formatCurrency(pendingAmount)})` 
          : "Pagar a Proveedor";

        container.append(`
          <button type="button" class="btn btn-outline-success btn-sm btn-pay-purchase font-weight-bold ml-2" 
            data-id="${compra.id_purchase}" data-total="${compra.total}" data-pending="${compra.pending_balance}" data-permission="purchases.update" data-write-action="true">
            <i class="fas fa-hand-holding-usd mr-1"></i> ${buttonLabel}
          </button>
        `);

        if (hasPayments) {
          container.append(`
            <button type="button" class="btn btn-outline-info btn-sm btn-view-purchase-payments font-weight-bold ml-2" 
              data-id="${compra.id_purchase}">
              <i class="fas fa-receipt mr-1"></i> Historial Pagos
            </button>
          `);
        }
      }
    }
  }

  function updateCashDrawerValidation() {
    const method = $("#pay_method").val();
    const amount = parseFloat($("#pay_amount").val()) || 0;

    if (method === "CASH") {
      if (!isCajaAbierta) {
        $("#pay_cash_warning").slideDown(200);
        $("#pay_cash_drawer_box").hide();
        $("#pay_insufficient_cash_alert").hide();
      } else {
        $("#pay_cash_warning").hide();
        $("#pay_cash_drawer_box").show();
        $("#pay_drawer_cash_display").text(formatCurrency(currentCashBalance));

        if (amount > currentCashBalance) {
          $("#insufficient_cash_amount").text(formatCurrency(currentCashBalance));
          $("#pay_insufficient_cash_alert").slideDown(200);
        } else {
          $("#pay_insufficient_cash_alert").slideUp(200);
        }
      }
    } else {
      $("#pay_cash_warning").hide();
      $("#pay_cash_drawer_box").hide();
      $("#pay_insufficient_cash_alert").hide();
    }
  }

  function setupActionButtonsListener() {
    $(document).off("click", ".btn-pay-purchase").on("click", ".btn-pay-purchase", async function () {
      const compraId = $(this).data("id");

      try {
        NotificationService.loading("Consultando estado de pagos...");
        const [paymentsResp] = await Promise.all([
          CompraService.obtenerPagosCompra(compraId),
          checkCajaEstado(true),
        ]);
        NotificationService.close();

        if (paymentsResp && paymentsResp.success && paymentsResp.data) {
          const d = paymentsResp.data;
          const pending = parseFloat(d.pending_balance || 0);

          if (pending <= 0) {
            NotificationService.toastInfo("Esta compra ya se encuentra pagada en su totalidad.");
            return;
          }

          $("#pay_purchase_id").val(compraId);
          $("#pay_total_display").text(formatCurrency(d.total_purchase));
          $("#pay_paid_display").text(formatCurrency(d.total_paid));
          $("#pay_pending_display").text(formatCurrency(d.pending_balance));
          $("#pay_amount").val(pending > 0 ? pending.toFixed(2) : "0.00");
          $("#pay_reference").val("");
          $("#pay_notes").val("");

          if (!isCajaAbierta) {
            $("#pay_method").val("TRANSFER");
            updateCashDrawerValidation();
            NotificationService.toastWarning(
              "La caja física se encuentra cerrada. Solo podrás registrar pagos mediante Transferencia o Tarjeta.",
              6000
            );
          } else {
            $("#pay_method").val("CASH");
            updateCashDrawerValidation();
          }

          $("#modalPagarCompra").modal("show");
        }
      } catch (err) {
        NotificationService.close();
        NotificationService.toastError("No se pudo cargar el estado de pagos de la compra.");
      }
    });

    $("#pay_method").off("change").on("change", updateCashDrawerValidation);
    $("#pay_amount").off("input change").on("input change", updateCashDrawerValidation);

    $(document).off("click", ".btn-view-purchase-payments").on("click", ".btn-view-purchase-payments", async function () {
      const compraId = $(this).data("id");
      if (!compraId) return;

      try {
        NotificationService.loading("Consultando historial de pagos...");
        const resp = await CompraService.obtenerPagosCompra(compraId);
        NotificationService.close();

        if (resp && resp.success && resp.data) {
          const d = resp.data;
          $("#historial_compra_id").text(compraId);
          $("#historial_total_compra").text(formatCurrency(d.total_purchase));
          $("#historial_total_pagado").text(formatCurrency(d.total_paid));
          $("#historial_saldo_pendiente").text(formatCurrency(d.pending_balance));

          const tbody = $("#historial_pagos_body");
          tbody.empty();

          if (d.payments && d.payments.length > 0) {
            d.payments.forEach(p => {
              const methodLabel = p.payment_method_display || p.payment_method;
              const isCash = p.payment_method === "CASH";
              const methodBadge = isCash 
                ? `<span class="badge badge-success"><i class="fas fa-money-bill-wave mr-1"></i>${methodLabel}</span>`
                : `<span class="badge badge-primary"><i class="fas fa-university mr-1"></i>${methodLabel}</span>`;
              const statusBadge = p.status === "COMPLETED" 
                ? `<span class="badge badge-success">Completado</span>`
                : `<span class="badge badge-warning">${p.status}</span>`;

              const tr = `
                <tr>
                  <td>${formatDate(p.created_at)}</td>
                  <td>${methodBadge}</td>
                  <td class="font-weight-bold text-success">${formatCurrency(p.amount)}</td>
                  <td>${p.reference || '<span class="text-muted">N/A</span>'}</td>
                  <td>${statusBadge}</td>
                  <td><small class="text-muted">${p.notes || '---'}</small></td>
                </tr>
              `;
              tbody.append(tr);
            });
          } else {
            tbody.append(`<tr><td colspan="6" class="text-center text-muted py-3">No hay pagos registrados para esta compra.</td></tr>`);
          }

          $("#modalHistorialPagosCompra").modal("show");
        }
      } catch (err) {
        NotificationService.close();
        NotificationService.toastError("No se pudo cargar el historial de pagos.");
      }
    });

    $("#form_pagar_compra").off("submit").on("submit", async function (e) {
      e.preventDefault();
      const compraId = $("#pay_purchase_id").val();
      const amount = parseFloat($("#pay_amount").val()) || 0;
      const method = $("#pay_method").val();
      const reference = $("#pay_reference").val().trim();
      const notes = $("#pay_notes").val().trim();

      if (amount <= 0) {
        NotificationService.toastError("El monto a pagar debe ser mayor a cero.");
        return;
      }

      if (method === "CASH") {
        if (!isCajaAbierta) {
          $("#pay_cash_warning").slideDown(200);
          NotificationService.warning(
            "Debe abrir una sesión de caja antes de registrar un pago a proveedor en efectivo. " +
            "Si desea registrar el pago sin caja, seleccione Transferencia Bancaria o Tarjeta.",
            "Caja Cerrada"
          );
          NotificationService.toastWarning("No puedes pagar en efectivo porque la caja se encuentra cerrada.", 6000);
          return;
        }

        if (amount > currentCashBalance) {
          $("#insufficient_cash_amount").text(formatCurrency(currentCashBalance));
          $("#pay_insufficient_cash_alert").slideDown(200);
          NotificationService.warning(
            `El monto a pagar ($${formatCurrency(amount)}) supera el efectivo disponible en caja ($${formatCurrency(currentCashBalance)}).\n\nSeleccione Transferencia Bancaria o Tarjeta, o pague un monto parcial de hasta $${formatCurrency(currentCashBalance)}.`,
            "Efectivo Insuficiente en Caja"
          );
          NotificationService.toastWarning(
            `Efectivo insuficiente. Solo dispones de $${formatCurrency(currentCashBalance)} en caja.`,
            6000
          );
          return;
        }
      }

      try {
        NotificationService.loading("Procesando pago a proveedor...");
        const resp = await CompraService.pagarCompra(compraId, {
          amount: amount,
          payment_method: method,
          reference: reference,
          notes: notes,
        });
        NotificationService.close();

        if (resp && (resp.success || resp.ok)) {
          NotificationService.toastSuccess("Pago a proveedor registrado correctamente.");
          $("#modalPagarCompra").modal("hide");
          $(`#${DETAIL_MODAL_ID}`).modal("hide");
          loadCompras(false);
          window.dispatchEvent(new CustomEvent("cash_session_updated"));
        } else {
          const errorMsg = NotificationService.getApiErrorMessage(
            resp,
            "Error al registrar el pago de la compra."
          );

          if (resp?.code === "CASH_SESSION_CLOSED" || errorMsg.toLowerCase().includes("caja cerrada") || errorMsg.toLowerCase().includes("debe tener una sesión de caja")) {
            isCajaAbierta = false;
            $("#pay_cash_warning").slideDown(200);
            NotificationService.warning(errorMsg, "Caja Cerrada");
            NotificationService.toastWarning(errorMsg);
          } else if (resp?.code === "INSUFFICIENT_CASH" || errorMsg.toLowerCase().includes("supera el efectivo") || errorMsg.toLowerCase().includes("disponible en caja")) {
            $("#insufficient_cash_amount").text(formatCurrency(currentCashBalance));
            $("#pay_insufficient_cash_alert").slideDown(200);
            NotificationService.warning(errorMsg, "Efectivo Insuficiente en Caja");
            NotificationService.toastWarning(errorMsg);
          } else {
            NotificationService.toastError(errorMsg);
          }
        }
      } catch (err) {
        NotificationService.close();
        const errorMsg = NotificationService.getApiErrorMessage(
          err,
          "Error inesperado al registrar el pago de la compra."
        );
        NotificationService.toastError(errorMsg);
      }
    });

    $(document).off("click", ".btn-action-purchase").on("click", ".btn-action-purchase", async function () {
      const action = $(this).data("action");
      const compraId = $(this).data("id");

      const actionMap = {
        "confirm": { verb: "confirmar", method: CompraService.confirmarCompra, color: "warning" },
        "receive": { verb: "recibir (ingresar a inventario)", method: CompraService.recibirCompra, color: "info" },
        "complete": { verb: "completar", method: CompraService.completarCompra, color: "success" },
        "cancel": { verb: "cancelar", method: CompraService.cancelarCompra, color: "danger" }
      };

      const config = actionMap[action];
      if (!config) return;

      const result = await NotificationService.warning(
        `¿Deseas ${config.verb} la compra #${compraId}?`,
        `Confirmar Acción`
      );

      if (!result.isConfirmed) return;

      try {
        $(this).prop("disabled", true).html('<i class="fas fa-spinner fa-spin mr-1"></i>Procesando...');

        const response = await config.method(compraId);
        if (response && response.success) {
          NotificationService.toastSuccess(`Compra #${compraId} actualizada correctamente.`);
          $(`#${DETAIL_MODAL_ID}`).modal("hide");
          loadCompras(false);
        } else {
          throw response;
        }
      } catch (error) {
        console.error(`[COMPRAS] Error al ${config.verb}:`, error);
        const errorMsg = NotificationService.getApiErrorMessage(error, `Ocurrió un error al ${config.verb} la compra.`);
        NotificationService.error(errorMsg);
      } finally {
        $(this).prop("disabled", false);
      }
    });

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

        } else {
          NotificationService.toastError("No se pudo obtener la información de la factura.");
        }
      } catch (error) {
        console.error("Error al imprimir:", error);
        NotificationService.toastError("Error al generar la impresión.");
      }
    });

    $(document).off("click", ".btn-view-invoice").on("click", ".btn-view-invoice", async function (e) {
      e.preventDefault();
      const invoiceId = $(this).data("id");
      if (!invoiceId) return;

      $("#factura_modal_loader").show();
      $("#factura_modal_content").hide();
      $("#modalVisualizarFactura").modal("show");

      try {
        const response = await CompraService.obtenerFacturaPorId(invoiceId);
        if (response && response.success && response.data) {
          const factura = response.data;

          $("#factura_modal_number").text(factura.invoice_number);
          $("#factura_modal_date").text(factura.issue_date || "N/A");

          let badgeClass = "badge-secondary";
          let statusLabel = factura.status;
          if (statusLabel === "DRAFT") { badgeClass = "badge-warning"; statusLabel = "Borrador"; }
          else if (statusLabel === "ISSUED") { badgeClass = "badge-success"; statusLabel = "Emitida"; }
          else if (statusLabel === "CANCELLED") { badgeClass = "badge-danger"; statusLabel = "Anulada"; }

          $("#factura_modal_status").html(`<span class="badge ${badgeClass}">${statusLabel}</span>`);
          const paymentStatus = factura.payment_status || (parseFloat(factura.total_paid || 0) >= parseFloat(factura.total || 0) && parseFloat(factura.total || 0) > 0 ? "PAID" : (parseFloat(factura.total_paid || 0) > 0 ? "PARTIAL" : "UNPAID"));
          $("#factura_modal_payment_status").html(getPaymentStatusBadge(paymentStatus));
          $("#factura_modal_purchase").text(factura.purchase || "N/A");
          $("#factura_modal_notes").text(factura.notes || "Sin observaciones");

          $("#factura_modal_subtotal").text(formatCurrency(factura.subtotal));
          $("#factura_modal_total").text(formatCurrency(factura.total));

          if (factura.total_paid !== undefined && factura.total_paid !== null) {
            $("#factura_modal_row_paid").show();
            $("#factura_modal_total_paid").text(formatCurrency(factura.total_paid));
            $("#factura_modal_row_pending").show();
            $("#factura_modal_pending_balance").text(formatCurrency(factura.pending_balance));
          } else {
            $("#factura_modal_row_paid").hide();
            $("#factura_modal_row_pending").hide();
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
          }
          $(".btn-print-invoice-modal").data("id", factura.id);

          $("#factura_modal_loader").hide();
          $("#factura_modal_content").fadeIn();
        } else {
          throw new Error("No se pudo cargar la factura");
        }
      } catch (error) {
        console.error("Error cargando factura:", error);
        $("#modalVisualizarFactura").modal("hide");
        NotificationService.toastError("No se pudo cargar el detalle de la factura");
      }
    });
  }

  // ───────────────────────────────────────────
  // DataTable con paginación server-side
  // ───────────────────────────────────────────

  const COLUMN_ORDERING_MAP = {
    1: "id_purchase",
    2: "supplier__business_name",
    3: "issue_date",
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
      buttons: DataTableHelper.getExportButtons("purchases", [1, 2, 3, 4, 5, 6]),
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

          if (filters.purchaseNumber) params.purchase_number = filters.purchaseNumber;
          if (filters.supplierId) params.supplier = filters.supplierId;
          if (filters.date) params.issue_date = filters.date;
          if (filters.subtotal !== "") {
            const parsedSub = parseMoneyValue(filters.subtotal);
            if (!Number.isNaN(parsedSub)) params.subtotal = parsedSub;
          }
          if (filters.total !== "") {
            const parsedTot = parseMoneyValue(filters.total);
            if (!Number.isNaN(parsedTot)) params.total = parsedTot;
          }
          if (filters.status === "COMPLETED") {
            params.status = "COMPLETED";
          } else if (filters.status === "PAID" || filters.status === "UNPAID") {
            params.payment_status = filters.status;
          }

          const response = await CompraService.listarComprasPaginadas(params);

          if (response?.success && response.data) {
            const rawCompras = response.data.results || [];
            const hasActiveFilters = Boolean(
              filters.purchaseNumber ||
              filters.supplierId ||
              filters.date ||
              filters.subtotal !== "" ||
              filters.total !== "" ||
              filters.status
            );

            const compras = hasActiveFilters
              ? applyClientFilters(rawCompras, filters)
              : rawCompras;

            const totalRecords = hasActiveFilters
              ? compras.length
              : (response.data.count || 0);

            const rows = compras.map((compra, index) => {
              const supplierName = compra.supplier_name || compra.supplier_document || "Desconocido";
              const purchaseNumber = compra.purchase_number || compra.number || `#${compra.id_purchase}`;
              const actions = buildActionsHtml(compra);

              return [
                data.start + index + 1,
                purchaseNumber,
                supplierName,
                compra.issue_date || "N/A",
                formatCurrency(compra.subtotal),
                formatCurrency(compra.total),
                `${getStatusBadge(compra.status)}<br><div class="mt-1">${getPaymentStatusBadge(getResolvedPaymentStatus(compra))}</div>`,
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
          console.error("[COMPRAS] Error server-side:", error);
          callback({ draw: data.draw, recordsTotal: 0, recordsFiltered: 0, data: [] });
        }
      },
      drawCallback: function () {
        $(".dataTables_paginate > .pagination").addClass("pagination-sm");
      },
    });
  }

  function buildActionsHtml(compra) {
    const compraId = compra.id_purchase ?? "";

    let cancelBtn = "";
    if (compra.status === "DRAFT" || compra.status === "PENDING") {
      cancelBtn = `
        <button type="button" class="btn btn-outline-danger btn-sm btn-action-purchase"
                title="Cancelar compra" data-action="cancel" data-id="${compraId}" data-permission="purchases.update" data-write-action="true">
          <i class="fas fa-ban"></i>
        </button>
      `;
    }

    return `
      <div class="btn-group">
        <button type="button" class="btn btn-outline-info btn-sm btn-view-purchase"
                title="Ver detalles" data-purchase-id="${compraId}" data-permission="purchases.view">
          <i class="fas fa-eye"></i>
        </button>
        ${cancelBtn}
      </div>
    `;
  }

  function loadCompras(resetPaging = true) {
    if (dataTableInstance) {
      dataTableInstance.ajax.reload(null, resetPaging);
    }
  }

  async function init() {
    const tbody = document.getElementById(TABLE_BODY_ID);
    if (!tbody) return;

    await checkCajaEstado(true);
    await cargarProveedoresFiltro();
    setupFiltersListener();
    initDataTable();
    setupViewDetailsListener();
    setupActionButtonsListener();
  }

  return Object.freeze({
    init,
  });
})();

export default CompraListController;