/**
 * ============================================================
 * Inventario PME
 * Finance Transfers Controller
 * ============================================================
 */

import FinanzasService from "../../services/finanzas_service.js";
import NotificationService from "../../core/notification.js";
import SecurityManager from "../../core/security.js";
import DataTableHelper from "../../utils/DataTableHelper.js";

const TransferenciasController = (() => {
  const TABLE_ID = "tbl_transferencias";
  let dataTable = null;
  let allTransferenciasCache = [];

  // IDs de filtros superiores
  const FILTER_DATE_ID = "filtro_fecha";
  const FILTER_SOURCE_ACCOUNT_ID = "filtro_cuenta_origen";
  const FILTER_DEST_ACCOUNT_ID = "filtro_cuenta_destino";
  const FILTER_AMOUNT_ID = "filtro_monto";
  const FILTER_REFERENCE_ID = "filtro_referencia";
  const FILTER_USER_ID = "filtro_usuario";
  const FILTER_STATUS_ID = "filtro_estado";
  const BTN_APPLY_FILTERS_ID = "btn_aplicar_filtros";
  const BTN_CLEAR_FILTERS_ID = "btn_limpiar_filtros";

  function formatCurrency(amount) {
    return new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: "COP",
      minimumFractionDigits: 2,
    }).format(parseFloat(amount) || 0);
  }

  function formatDate(dateStr) {
    if (!dateStr) return "N/A";
    return dateStr;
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
      if (Math.abs(Math.abs(actualNum) - Math.abs(targetNum)) <= 0.009) {
        return true;
      }
    }

    const cleanFilter = String(filterInputValue).trim().toLowerCase();
    const actualRawStr = String(rawFieldValue ?? "").toLowerCase();
    const actualDigits = Number.isNaN(actualNum) ? actualRawStr : String(Math.abs(actualNum));

    return actualRawStr.includes(cleanFilter) || actualDigits.includes(cleanFilter);
  }

  function getStatusBadge(status) {
    if (status === "COMPLETED") {
      return '<span class="badge badge-success px-2 py-1">Completada</span>';
    }
    if (status === "REVERSED") {
      return '<span class="badge badge-secondary px-2 py-1">Reversada</span>';
    }
    return '<span class="badge badge-secondary px-2 py-1">Cancelada</span>';
  }

  function getCurrentFilters() {
    return {
      date: ($(`#${FILTER_DATE_ID}`).val() || "").trim(),
      sourceAccount: ($(`#${FILTER_SOURCE_ACCOUNT_ID}`).val() || "").trim(),
      destinationAccount: ($(`#${FILTER_DEST_ACCOUNT_ID}`).val() || "").trim(),
      amount: ($(`#${FILTER_AMOUNT_ID}`).val() || "").trim(),
      reference: ($(`#${FILTER_REFERENCE_ID}`).val() || "").trim(),
      user: ($(`#${FILTER_USER_ID}`).val() || "").trim(),
      status: ($(`#${FILTER_STATUS_ID}`).val() || "").trim(),
    };
  }

  function applyClientFilters(transferencias, filters) {
    return transferencias.filter((trf) => {
      if (filters.date) {
        const trfDate = normalizeDateOnly(trf.transfer_date ?? trf.date ?? trf.created_at ?? "");
        if (trfDate !== filters.date) {
          return false;
        }
      }

      if (filters.sourceAccount) {
        const srcId = String(
          trf.source_account_id ??
            trf.source_account?.id_financial_account ??
            trf.source_account?.id ??
            trf.source_account ??
            ""
        );
        if (srcId !== filters.sourceAccount) {
          return false;
        }
      }

      if (filters.destinationAccount) {
        const dstId = String(
          trf.destination_account_id ??
            trf.destination_account?.id_financial_account ??
            trf.destination_account?.id ??
            trf.destination_account ??
            ""
        );
        if (dstId !== filters.destinationAccount) {
          return false;
        }
      }

      if (filters.amount !== "") {
        if (!matchesAmountFilter(trf.amount, filters.amount)) {
          return false;
        }
      }

      if (filters.reference) {
        const refStr = String(trf.reference ?? "").toLowerCase();
        if (!refStr.includes(filters.reference.toLowerCase())) {
          return false;
        }
      }

      if (filters.user) {
        const userStr = String(trf.user_name ?? trf.user ?? "Sistema").toLowerCase();
        if (!userStr.includes(filters.user.toLowerCase())) {
          return false;
        }
      }

      if (filters.status) {
        const statusStr = String(trf.status ?? "").toUpperCase();
        if (statusStr !== filters.status.toUpperCase()) {
          return false;
        }
      }

      return true;
    });
  }

  async function cargarCuentasFiltro() {
    try {
      const res = await FinanzasService.listarCuentas();
      if (res && res.success && res.data) {
        const selOrigen = $(`#${FILTER_SOURCE_ACCOUNT_ID}`);
        const selDestino = $(`#${FILTER_DEST_ACCOUNT_ID}`);
        selOrigen.find("option:not(:first)").remove();
        selDestino.find("option:not(:first)").remove();

        const accounts = Array.isArray(res.data) ? res.data : (res.data.results || []);
        accounts.forEach((acc) => {
          const opt = `<option value="${acc.id_financial_account}">${acc.name}</option>`;
          selOrigen.append(opt);
          selDestino.append(opt);
        });
      }
    } catch (err) {
      console.error("[TRANSFERENCIAS] Error al cargar cuentas filtro:", err);
    }
  }

  async function cargarCuentasParaModal() {
    try {
      const res = await FinanzasService.listarCuentas();
      if (res && res.success && res.data) {
        const origen = $("#modal_transf_origen");
        const destino = $("#modal_transf_destino");
        origen.empty().append('<option value="" disabled selected>Seleccione cuenta origen</option>');
        destino.empty().append('<option value="" disabled selected>Seleccione cuenta destino</option>');

        const accounts = Array.isArray(res.data) ? res.data : (res.data.results || []);
        accounts.forEach((acc) => {
          const opt = `<option value="${acc.id_financial_account}">${acc.name} (Saldo: ${formatCurrency(acc.current_balance)})</option>`;
          origen.append(opt);
          destino.append(opt);
        });
      }
    } catch (err) {
      console.error("[TRANSFERENCIAS] Error al cargar cuentas:", err);
    }
  }

  async function cargarTransferencias() {
    const filters = getCurrentFilters();
    const params = {};

    if (filters.date) {
      params.transfer_date = filters.date;
      params.start_date = filters.date;
      params.end_date = filters.date;
    }
    if (filters.sourceAccount) params.source_account_id = filters.sourceAccount;
    if (filters.destinationAccount) params.destination_account_id = filters.destinationAccount;
    if (filters.amount !== "") {
      const parsedAmount = parseMoneyValue(filters.amount);
      if (!Number.isNaN(parsedAmount)) params.amount = parsedAmount;
    }
    if (filters.reference) params.reference = filters.reference;
    if (filters.user) params.user = filters.user;
    if (filters.status) params.status = filters.status;

    try {
      const res = await FinanzasService.listarTransferencias(params);
      const rawTransferencias = res && res.data
        ? (Array.isArray(res.data) ? res.data : res.data.results || [])
        : [];

      allTransferenciasCache = rawTransferencias;
      const filtradas = applyClientFilters(rawTransferencias, filters);
      renderTabla(filtradas);
    } catch (err) {
      console.error("[TRANSFERENCIAS] Error:", err);
      NotificationService.error("No fue posible cargar las transferencias.");
    }
  }

  function renderTabla(data) {
    if (dataTable) {
      dataTable.destroy();
      dataTable = null;
    }

    const tbody = $("#tbody_transferencias");
    tbody.empty();

    data.forEach((trf) => {
      const isCompleted = trf.status === "COMPLETED";
      const canCancel = SecurityManager.hasPermission("finance.transfer") && isCompleted;

      const actionBtn = canCancel
        ? `<button type="button" class="btn btn-outline-danger btn-xs font-weight-bold btn-cancelar-transf" data-id="${trf.id_financial_transfer}" title="Cancelar Transferencia">
            <i class="fas fa-ban mr-1"></i> Cancelar
           </button>`
        : '<span class="text-muted small">Sin acciones</span>';

      tbody.append(`
        <tr>
          <td>${formatDate(trf.transfer_date)}</td>
          <td class="font-weight-bold text-danger"><i class="fas fa-arrow-up mr-1"></i>${trf.source_account_name || "Cuenta #" + trf.source_account}</td>
          <td class="font-weight-bold text-success"><i class="fas fa-arrow-down mr-1"></i>${trf.destination_account_name || "Cuenta #" + trf.destination_account}</td>
          <td class="text-right font-weight-bold text-dark">${formatCurrency(trf.amount)}</td>
          <td><small class="text-muted">${trf.reference || "N/A"}</small></td>
          <td><small>${trf.user_name || "Sistema"}</small></td>
          <td>${getStatusBadge(trf.status)}</td>
          <td class="text-center">${actionBtn}</td>
        </tr>
      `);
    });

    dataTable = $(`#${TABLE_ID}`).DataTable({
      dom: DataTableHelper.DEFAULT_DOM,
      language: DataTableHelper.LANGUAGE_ES,
      pageLength: 15,
      order: [[0, "desc"]],
      buttons: DataTableHelper.getExportButtons("finance", [0, 1, 2, 3, 4, 5, 6]),
    });
  }

  function setupEventListeners() {
    $(`#${BTN_APPLY_FILTERS_ID}`).on("click", () => cargarTransferencias());

    $(`#${FILTER_DATE_ID}, #${FILTER_SOURCE_ACCOUNT_ID}, #${FILTER_DEST_ACCOUNT_ID}, #${FILTER_STATUS_ID}`).on(
      "change",
      () => cargarTransferencias()
    );

    $(`#${FILTER_AMOUNT_ID}, #${FILTER_REFERENCE_ID}, #${FILTER_USER_ID}`).on("keypress", function (e) {
      if (e.which === 13) {
        e.preventDefault();
        cargarTransferencias();
      }
    });

    $(`#${BTN_CLEAR_FILTERS_ID}`).on("click", () => {
      $(`#${FILTER_DATE_ID}`).val("");
      $(`#${FILTER_SOURCE_ACCOUNT_ID}`).val("");
      $(`#${FILTER_DEST_ACCOUNT_ID}`).val("");
      $(`#${FILTER_AMOUNT_ID}`).val("");
      $(`#${FILTER_REFERENCE_ID}`).val("");
      $(`#${FILTER_USER_ID}`).val("");
      $(`#${FILTER_STATUS_ID}`).val("");
      cargarTransferencias();
    });

    $("#btn_abrir_modal_transferencia").on("click", () => {
      if (!SecurityManager.hasPermission("finance.transfer")) {
        NotificationService.warning("No tiene permisos para realizar transferencias.");
        return;
      }
      $("#formNuevaTransferencia")[0].reset();
      $("#modal_transf_fecha").val(new Date().toISOString().split("T")[0]);
      cargarCuentasParaModal();
      $("#modalNuevaTransferencia").modal("show");
    });

    // Enviar formulario de transferencia
    $("#formNuevaTransferencia").on("submit", async function (e) {
      e.preventDefault();
      const sourceId = parseInt($("#modal_transf_origen").val());
      const destId = parseInt($("#modal_transf_destino").val());

      if (sourceId === destId) {
        NotificationService.warning("La cuenta origen y la cuenta destino deben ser diferentes.");
        return;
      }

      const payload = {
        source_account_id: sourceId,
        destination_account_id: destId,
        amount: $("#modal_transf_monto").val(),
        transfer_date: $("#modal_transf_fecha").val(),
        reference: $("#modal_transf_referencia").val().trim(),
        notes: $("#modal_transf_notas").val().trim(),
      };

      $("#btn_submit_transferencia").prop("disabled", true).text("Transfiriendo...");

      try {
        await FinanzasService.ejecutarTransferencia(payload);
        NotificationService.success("Transferencia ejecutada exitosamente.");
        $("#modalNuevaTransferencia").modal("hide");
        cargarTransferencias();
      } catch (err) {
        console.error(err);
        const msg = err.response?.data?.message || "Error al procesar la transferencia.";
        NotificationService.error(msg);
      } finally {
        $("#btn_submit_transferencia").prop("disabled", false).text("Transferir Fondos");
      }
    });

    // Cancelar transferencia
    $(document).on("click", ".btn-cancelar-transf", async function () {
      const trfId = $(this).data("id");

      const { value: reason } = await Swal.fire({
        title: "Cancelar Transferencia",
        text: "Esta operación restaurará los fondos en la cuenta de origen. Ingrese el motivo de la cancelación:",
        input: "textarea",
        inputPlaceholder: "Motivo de la cancelación...",
        showCancelButton: true,
        confirmButtonColor: "#EF4444",
        confirmButtonText: "Confirmar Cancelación",
        cancelButtonText: "Regresar",
        inputValidator: (val) => {
          if (!val || !val.trim()) {
            return "Debe ingresar una justificación obligatoria.";
          }
        },
      });

      if (reason) {
        try {
          await FinanzasService.cancelarTransferencia(trfId, reason.trim());
          NotificationService.success("Transferencia cancelada y saldos restaurados satisfactoriamente.");
          cargarTransferencias();
        } catch (err) {
          console.error(err);
          const msg = err.response?.data?.message || "No se pudo cancelar la transferencia.";
          NotificationService.error(msg);
        }
      }
    });
  }

  return {
    init: () => {
      if (!SecurityManager.hasPermission("finance.view")) {
        SecurityManager.redirectIfUnauthorized("finance.view");
        return;
      }
      setupEventListeners();
      cargarCuentasFiltro();
      cargarTransferencias();
    },
  };
})();

export default TransferenciasController;