/**
 * ============================================================
 * Inventario PME
 * Finance Reconciliations Controller
 * ============================================================
 */

import FinanzasService from "../../services/finanzas_service.js";
import NotificationService from "../../core/notification.js";
import SecurityManager from "../../core/security.js";
import DataTableHelper from "../../utils/DataTableHelper.js";

const ConciliacionesController = (() => {
  const TABLE_ID = "tbl_conciliaciones";
  let dataTable = null;
  let allConciliacionesCache = [];

  // IDs de filtros superiores
  const FILTER_ACCOUNT_ID = "filtro_cuenta";
  const FILTER_FROM_DATE_ID = "filtro_desde";
  const FILTER_TO_DATE_ID = "filtro_hasta";
  const FILTER_BOOK_BALANCE_ID = "filtro_saldo_libros";
  const FILTER_STATEMENT_BALANCE_ID = "filtro_saldo_extracto";
  const FILTER_DIFFERENCE_ID = "filtro_diferencia";
  const FILTER_STATUS_ID = "filtro_estado";
  const FILTER_CLOSED_DATE_ID = "filtro_cierre";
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
      if (Math.abs(actualNum - targetNum) <= 0.009) {
        return true;
      }
    }

    const cleanFilter = String(filterInputValue).trim().toLowerCase();
    const actualRawStr = String(rawFieldValue ?? "").toLowerCase();
    const actualDigits = Number.isNaN(actualNum) ? actualRawStr : String(actualNum);

    return actualRawStr.includes(cleanFilter) || actualDigits.includes(cleanFilter);
  }

  function getStatusBadge(status) {
    if (status === "RECONCILED") {
      return '<span class="badge badge-success px-2 py-1"><i class="fas fa-check-circle mr-1"></i>Conciliada</span>';
    }
    if (status === "CLOSED") {
      return '<span class="badge badge-secondary px-2 py-1"><i class="fas fa-lock mr-1"></i>Cerrada</span>';
    }
    if (status === "CANCELLED") {
      return '<span class="badge badge-danger px-2 py-1"><i class="fas fa-ban mr-1"></i>Cancelada</span>';
    }
    return '<span class="badge badge-warning px-2 py-1"><i class="fas fa-clock mr-1"></i>En Proceso</span>';
  }

  function getCurrentFilters() {
    return {
      account: ($(`#${FILTER_ACCOUNT_ID}`).val() || "").trim(),
      fromDate: ($(`#${FILTER_FROM_DATE_ID}`).val() || "").trim(),
      toDate: ($(`#${FILTER_TO_DATE_ID}`).val() || "").trim(),
      bookBalance: ($(`#${FILTER_BOOK_BALANCE_ID}`).val() || "").trim(),
      statementBalance: ($(`#${FILTER_STATEMENT_BALANCE_ID}`).val() || "").trim(),
      difference: ($(`#${FILTER_DIFFERENCE_ID}`).val() || "").trim(),
      status: ($(`#${FILTER_STATUS_ID}`).val() || "").trim(),
      closedDate: ($(`#${FILTER_CLOSED_DATE_ID}`).val() || "").trim(),
    };
  }

  function applyClientFilters(conciliaciones, filters) {
    return conciliaciones.filter((rec) => {
      if (filters.account) {
        const accId = String(
          rec.account_id ?? rec.account?.id_financial_account ?? rec.account?.id ?? rec.account ?? ""
        );
        if (accId !== filters.account) {
          return false;
        }
      }

      if (filters.fromDate) {
        const startDate = normalizeDateOnly(rec.start_date ?? "");
        if (startDate !== filters.fromDate) {
          return false;
        }
      }

      if (filters.toDate) {
        const endDate = normalizeDateOnly(rec.end_date ?? "");
        if (endDate !== filters.toDate) {
          return false;
        }
      }

      if (filters.bookBalance !== "") {
        if (!matchesAmountFilter(rec.book_balance, filters.bookBalance)) {
          return false;
        }
      }

      if (filters.statementBalance !== "") {
        if (!matchesAmountFilter(rec.statement_balance, filters.statementBalance)) {
          return false;
        }
      }

      if (filters.difference !== "") {
        const cleanDiffFilter = filters.difference.trim().toLowerCase();
        const diffVal = parseFloat(rec.difference) || 0;
        const isExact = Math.abs(diffVal) < 0.01;

        if (cleanDiffFilter === "exacto" && !isExact) {
          return false;
        }
        if (cleanDiffFilter !== "exacto" && !matchesAmountFilter(rec.difference, filters.difference)) {
          return false;
        }
      }

      if (filters.status) {
        const statusStr = String(rec.status ?? "").toUpperCase();
        if (filters.status === "OPEN") {
          if (statusStr !== "OPEN" && statusStr !== "DRAFT") {
            return false;
          }
        } else if (statusStr !== filters.status.toUpperCase()) {
          return false;
        }
      }

      if (filters.closedDate) {
        const closedDate = normalizeDateOnly(rec.reconciled_at ? rec.reconciled_at.split("T")[0] : "");
        if (closedDate !== filters.closedDate) {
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
        const select = $(`#${FILTER_ACCOUNT_ID}`);
        select.find("option:not(:first)").remove();

        const accounts = Array.isArray(res.data) ? res.data : (res.data.results || []);
        accounts.forEach((acc) => {
          select.append(`<option value="${acc.id_financial_account}">${acc.name}</option>`);
        });
      }
    } catch (err) {
      console.error("[CONCILIACIONES] Error al cargar cuentas filtro:", err);
    }
  }

  async function cargarCuentasParaModal() {
    try {
      const res = await FinanzasService.listarCuentas();
      if (res && res.success && res.data) {
        const select = $("#modal_recon_cuenta");
        select.empty().append('<option value="" disabled selected>Seleccione cuenta</option>');

        const accounts = Array.isArray(res.data) ? res.data : (res.data.results || []);
        accounts.forEach((acc) => {
          select.append(`<option value="${acc.id_financial_account}">${acc.name} (${acc.bank_name || "Caja"}) - Saldo actual: ${formatCurrency(acc.current_balance)}</option>`);
        });
      }
    } catch (err) {
      console.error("[CONCILIACIONES] Error al cargar cuentas:", err);
    }
  }

  async function cargarConciliaciones() {
    const filters = getCurrentFilters();
    const params = {};

    if (filters.account) params.account_id = filters.account;
    if (filters.fromDate) params.start_date = filters.fromDate;
    if (filters.toDate) params.end_date = filters.toDate;
    if (filters.bookBalance !== "") {
      const parsedBook = parseMoneyValue(filters.bookBalance);
      if (!Number.isNaN(parsedBook)) params.book_balance = parsedBook;
    }
    if (filters.statementBalance !== "") {
      const parsedStmt = parseMoneyValue(filters.statementBalance);
      if (!Number.isNaN(parsedStmt)) params.statement_balance = parsedStmt;
    }
    if (filters.difference !== "") {
      const parsedDiff = parseMoneyValue(filters.difference);
      if (!Number.isNaN(parsedDiff)) params.difference = parsedDiff;
    }
    if (filters.status) params.status = filters.status;
    if (filters.closedDate) params.reconciled_at = filters.closedDate;

    try {
      const res = await FinanzasService.listarConciliaciones(params);
      const rawConciliaciones = res && res.data
        ? (Array.isArray(res.data) ? res.data : res.data.results || [])
        : [];

      allConciliacionesCache = rawConciliaciones;
      const filtradas = applyClientFilters(rawConciliaciones, filters);
      renderTabla(filtradas);
    } catch (err) {
      console.error("[CONCILIACIONES] Error:", err);
      NotificationService.error("No se pudieron cargar las conciliaciones.");
    }
  }

  function renderTabla(data) {
    if (dataTable) {
      dataTable.destroy();
      dataTable = null;
    }

    const tbody = $("#tbody_conciliaciones");
    tbody.empty();

    data.forEach((rec) => {
      const isDraft = rec.status === "DRAFT";
      const canClose = SecurityManager.hasPermission("finance.reconcile") && isDraft;

      const diff = parseFloat(rec.difference) || 0;
      let diffHtml = "";
      if (Math.abs(diff) < 0.01) {
        diffHtml = '<span class="badge badge-light text-success font-weight-bold"><i class="fas fa-check mr-1"></i>Exacto</span>';
      } else if (diff > 0) {
        diffHtml = `<span class="text-success font-weight-bold">+${formatCurrency(diff)}</span>`;
      } else {
        diffHtml = `<span class="text-danger font-weight-bold">${formatCurrency(diff)}</span>`;
      }

      const actionBtn = canClose
        ? `<button type="button" class="btn btn-outline-success btn-xs font-weight-bold btn-cerrar-recon" data-id="${rec.id_reconciliation}" title="Aprobar y Cerrar Conciliación">
            <i class="fas fa-check mr-1"></i> Aprobar Cierre
           </button>`
        : '<span class="text-muted small">Cerrada</span>';

      tbody.append(`
        <tr>
          <td class="font-weight-bold text-dark">${rec.account_name || "Cuenta #" + rec.account}</td>
          <td>${formatDate(rec.start_date)}</td>
          <td>${formatDate(rec.end_date)}</td>
          <td class="text-right text-muted">${formatCurrency(rec.book_balance)}</td>
          <td class="text-right font-weight-bold text-primary">${formatCurrency(rec.statement_balance)}</td>
          <td class="text-right">${diffHtml}</td>
          <td>${getStatusBadge(rec.status)}</td>
          <td><small class="text-muted">${rec.reconciled_at ? formatDate(rec.reconciled_at.split("T")[0]) : "Pendiente"}</small></td>
          <td class="text-center">${actionBtn}</td>
        </tr>
      `);
    });

    dataTable = $(`#${TABLE_ID}`).DataTable({
      dom: DataTableHelper.DEFAULT_DOM,
      language: DataTableHelper.LANGUAGE_ES,
      pageLength: 15,
      order: [[2, "desc"]],
      buttons: DataTableHelper.getExportButtons("finance", [0, 1, 2, 3, 4, 5, 6, 7]),
    });
  }

  function setupEventListeners() {
    $(`#${BTN_APPLY_FILTERS_ID}`).on("click", () => cargarConciliaciones());

    $(`#${FILTER_ACCOUNT_ID}, #${FILTER_FROM_DATE_ID}, #${FILTER_TO_DATE_ID}, #${FILTER_STATUS_ID}, #${FILTER_CLOSED_DATE_ID}`).on(
      "change",
      () => cargarConciliaciones()
    );

    $(`#${FILTER_BOOK_BALANCE_ID}, #${FILTER_STATEMENT_BALANCE_ID}, #${FILTER_DIFFERENCE_ID}`).on("keypress", function (e) {
      if (e.which === 13) {
        e.preventDefault();
        cargarConciliaciones();
      }
    });

    $(`#${BTN_CLEAR_FILTERS_ID}`).on("click", () => {
      $(`#${FILTER_ACCOUNT_ID}`).val("");
      $(`#${FILTER_FROM_DATE_ID}`).val("");
      $(`#${FILTER_TO_DATE_ID}`).val("");
      $(`#${FILTER_BOOK_BALANCE_ID}`).val("");
      $(`#${FILTER_STATEMENT_BALANCE_ID}`).val("");
      $(`#${FILTER_DIFFERENCE_ID}`).val("");
      $(`#${FILTER_STATUS_ID}`).val("");
      $(`#${FILTER_CLOSED_DATE_ID}`).val("");
      cargarConciliaciones();
    });

    $("#btn_abrir_modal_conciliacion").on("click", () => {
      if (!SecurityManager.hasPermission("finance.reconcile")) {
        NotificationService.warning("No tiene permisos para iniciar conciliaciones.");
        return;
      }
      $("#formNuevaConciliacion")[0].reset();

      // Fechas por defecto: primer día del mes actual y fecha actual
      const now = new Date();
      const primerDiaMes = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split("T")[0];
      $("#modal_recon_inicio").val(primerDiaMes);
      $("#modal_recon_fin").val(now.toISOString().split("T")[0]);

      cargarCuentasParaModal();
      $("#modalNuevaConciliacion").modal("show");
    });

    // Enviar conciliación
    $("#formNuevaConciliacion").on("submit", async function (e) {
      e.preventDefault();
      const payload = {
        account_id: parseInt($("#modal_recon_cuenta").val()),
        start_date: $("#modal_recon_inicio").val(),
        end_date: $("#modal_recon_fin").val(),
        statement_balance: $("#modal_recon_extracto").val(),
        notes: $("#modal_recon_notas").val().trim(),
      };

      if (payload.start_date > payload.end_date) {
        NotificationService.warning("La fecha de inicio no puede ser posterior a la fecha de corte.");
        return;
      }

      $("#btn_submit_conciliacion").prop("disabled", true).text("Registrando...");

      try {
        await FinanzasService.iniciarConciliacion(payload);
        NotificationService.success("Proceso de conciliación registrado con éxito.");
        $("#modalNuevaConciliacion").modal("hide");
        cargarConciliaciones();
      } catch (err) {
        console.error(err);
        const msg = err.response?.data?.message || "Error al iniciar conciliación.";
        NotificationService.error(msg);
      } finally {
        $("#btn_submit_conciliacion").prop("disabled", false).text("Registrar Conciliación");
      }
    });

    // Aprobar y Cerrar Conciliación
    $(document).on("click", ".btn-cerrar-recon", async function () {
      const reconId = $(this).data("id");

      const confirm = await NotificationService.confirm(
        "¿Está seguro de cerrar y aprobar esta conciliación? El saldo en libros se cotejará definitivamente con el extracto bancario.",
        "Aprobar Conciliación"
      );

      if (confirm.isConfirmed) {
        try {
          await FinanzasService.cerrarConciliacion(reconId);
          NotificationService.success("Conciliación aprobada y cerrada satisfactoriamente.");
          cargarConciliaciones();
        } catch (err) {
          console.error(err);
          const msg = err.response?.data?.message || "No se pudo cerrar la conciliación.";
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
      cargarConciliaciones();
    },
  };
})();

export default ConciliacionesController;