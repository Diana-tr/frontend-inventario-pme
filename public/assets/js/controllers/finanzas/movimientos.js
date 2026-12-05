/**
 * ============================================================
 * Inventario PME
 * Finance Movements Controller
 * ============================================================
 */

import FinanzasService from "../../services/finanzas_service.js";
import NotificationService from "../../core/notification.js";
import SecurityManager from "../../core/security.js";
import DataTableHelper from "../../utils/DataTableHelper.js";

const MovimientosController = (() => {
  const TABLE_ID = "tbl_movimientos";
  let dataTable = null;
  let allMovimientosCache = [];

  // IDs de filtros superiores
  const FILTER_DATE_ID = "filtro_fecha";
  const FILTER_ACCOUNT_ID = "filtro_cuenta";
  const FILTER_TYPE_ID = "filtro_tipo";
  const FILTER_CATEGORY_ID = "filtro_categoria";
  const FILTER_DESCRIPTION_ID = "filtro_descripcion";
  const FILTER_METHOD_ID = "filtro_metodo";
  const FILTER_AMOUNT_ID = "filtro_monto";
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
    const map = {
      COMPLETED: '<span class="badge badge-success px-2 py-1">Completado</span>',
      REVERSED: '<span class="badge badge-secondary px-2 py-1">Reversado</span>',
      CANCELLED: '<span class="badge badge-danger px-2 py-1">Cancelado</span>',
    };
    return map[status] || `<span class="badge badge-light px-2 py-1">${status}</span>`;
  }

  function getTypeBadge(type) {
    if (type === "INFLOW") {
      return '<span class="badge badge-success px-2 py-1"><i class="fas fa-arrow-down mr-1"></i>Ingreso</span>';
    }
    return '<span class="badge badge-danger px-2 py-1"><i class="fas fa-arrow-up mr-1"></i>Egreso</span>';
  }

  function getCurrentFilters() {
    return {
      date: ($(`#${FILTER_DATE_ID}`).val() || "").trim(),
      account: ($(`#${FILTER_ACCOUNT_ID}`).val() || "").trim(),
      type: ($(`#${FILTER_TYPE_ID}`).val() || "").trim(),
      category: ($(`#${FILTER_CATEGORY_ID}`).val() || "").trim(),
      description: ($(`#${FILTER_DESCRIPTION_ID}`).val() || "").trim(),
      method: ($(`#${FILTER_METHOD_ID}`).val() || "").trim(),
      amount: ($(`#${FILTER_AMOUNT_ID}`).val() || "").trim(),
      status: ($(`#${FILTER_STATUS_ID}`).val() || "").trim(),
    };
  }

  function applyClientFilters(movimientos, filters) {
    return movimientos.filter((mov) => {
      if (filters.date) {
        const movDate = normalizeDateOnly(mov.movement_date ?? mov.date ?? mov.created_at ?? "");
        if (movDate !== filters.date) {
          return false;
        }
      }

      if (filters.account) {
        const accId = String(
          mov.account_id ?? mov.account?.id_financial_account ?? mov.account?.id ?? mov.account ?? ""
        );
        if (accId !== filters.account) {
          return false;
        }
      }

      if (filters.type) {
        const movType = String(mov.movement_type ?? mov.type ?? "").toUpperCase();
        if (movType !== filters.type.toUpperCase()) {
          return false;
        }
      }

      if (filters.category) {
        const catStr = String(mov.category_name ?? mov.category ?? "General").toLowerCase();
        if (!catStr.includes(filters.category.toLowerCase())) {
          return false;
        }
      }

      if (filters.description) {
        const descStr = String(mov.description ?? "").toLowerCase();
        const refStr = String(mov.reference ?? "").toLowerCase();
        const q = filters.description.toLowerCase();
        if (!descStr.includes(q) && !refStr.includes(q)) {
          return false;
        }
      }

      if (filters.method) {
        const methodStr = String(mov.payment_method ?? mov.method ?? "").toUpperCase();
        if (methodStr !== filters.method.toUpperCase()) {
          return false;
        }
      }

      if (filters.amount !== "") {
        if (!matchesAmountFilter(mov.amount, filters.amount)) {
          return false;
        }
      }

      if (filters.status) {
        const statusStr = String(mov.status ?? "").toUpperCase();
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
        const select = $(`#${FILTER_ACCOUNT_ID}`);
        select.find("option:not(:first)").remove();
        const accounts = Array.isArray(res.data) ? res.data : (res.data.results || []);
        accounts.forEach((acc) => {
          select.append(`<option value="${acc.id_financial_account}">${acc.name}</option>`);
        });
      }
    } catch (err) {
      console.error("[MOVIMIENTOS] Error al cargar cuentas filtro:", err);
    }
  }

  async function cargarMovimientos() {
    const filters = getCurrentFilters();
    const params = {};

    if (filters.account) params.account_id = filters.account;
    if (filters.type) params.movement_type = filters.type;
    if (filters.date) {
      params.movement_date = filters.date;
      params.start_date = filters.date;
      params.end_date = filters.date;
    }
    if (filters.category) params.category = filters.category;
    if (filters.description) params.description = filters.description;
    if (filters.method) params.payment_method = filters.method;
    if (filters.amount !== "") {
      const parsedAmount = parseMoneyValue(filters.amount);
      if (!Number.isNaN(parsedAmount)) params.amount = parsedAmount;
    }
    if (filters.status) params.status = filters.status;

    try {
      const res = await FinanzasService.listarMovimientos(params);
      const rawMovimientos = res && res.data
        ? (Array.isArray(res.data) ? res.data : res.data.results || [])
        : [];

      allMovimientosCache = rawMovimientos;
      const filtrados = applyClientFilters(rawMovimientos, filters);
      renderTabla(filtrados);
    } catch (err) {
      console.error("[MOVIMIENTOS] Error:", err);
      NotificationService.error("No se pudieron cargar los movimientos de tesorería.");
    }
  }

  function renderTabla(data) {
    if (dataTable) {
      dataTable.destroy();
      dataTable = null;
    }

    const tbody = $("#tbody_movimientos");
    tbody.empty();

    data.forEach((mov) => {
      const isCompleted = mov.status === "COMPLETED";
      const canReverse = SecurityManager.hasPermission("finance.update") && isCompleted;

      const actionBtn = canReverse
        ? `<button type="button" class="btn btn-outline-danger btn-xs font-weight-bold btn-reversar" data-id="${mov.id_financial_movement}" title="Reversar Movimiento">
            <i class="fas fa-undo mr-1"></i> Reversar
           </button>`
        : '<span class="text-muted small">Sin acciones</span>';

      const amountFormatted =
        mov.movement_type === "INFLOW"
          ? `<span class="text-success font-weight-bold">+${formatCurrency(mov.amount)}</span>`
          : `<span class="text-danger font-weight-bold">-${formatCurrency(mov.amount)}</span>`;

      tbody.append(`
        <tr>
          <td>${formatDate(mov.movement_date)}</td>
          <td class="font-weight-bold">${mov.account_name || "Cuenta #" + mov.account}</td>
          <td>${getTypeBadge(mov.movement_type)}</td>
          <td><span class="badge badge-light border">${mov.category_name || "General"}</span></td>
          <td>
            <div class="font-weight-bold">${mov.description}</div>
            ${mov.reference ? `<small class="text-muted"><i class="fas fa-barcode mr-1"></i>${mov.reference}</small>` : ""}
          </td>
          <td><small class="text-uppercase">${mov.payment_method || "N/A"}</small></td>
          <td class="text-right">${amountFormatted}</td>
          <td>${getStatusBadge(mov.status)}</td>
          <td class="text-center">${actionBtn}</td>
        </tr>
      `);
    });

    dataTable = $(`#${TABLE_ID}`).DataTable({
      dom: DataTableHelper.DEFAULT_DOM,
      language: DataTableHelper.LANGUAGE_ES,
      pageLength: 15,
      order: [[0, "desc"]],
      buttons: DataTableHelper.getExportButtons("finance", [0, 1, 2, 3, 4, 5, 6, 7]),
    });
  }

  function setupEventListeners() {
    $(`#${BTN_APPLY_FILTERS_ID}`).on("click", () => cargarMovimientos());

    $(`#${FILTER_ACCOUNT_ID}, #${FILTER_TYPE_ID}, #${FILTER_DATE_ID}, #${FILTER_METHOD_ID}, #${FILTER_STATUS_ID}`).on(
      "change",
      () => cargarMovimientos()
    );

    $(`#${FILTER_CATEGORY_ID}, #${FILTER_DESCRIPTION_ID}, #${FILTER_AMOUNT_ID}`).on("keypress", function (e) {
      if (e.which === 13) {
        e.preventDefault();
        cargarMovimientos();
      }
    });

    $(`#${BTN_CLEAR_FILTERS_ID}`).on("click", () => {
      $(`#${FILTER_DATE_ID}`).val("");
      $(`#${FILTER_ACCOUNT_ID}`).val("");
      $(`#${FILTER_TYPE_ID}`).val("");
      $(`#${FILTER_CATEGORY_ID}`).val("");
      $(`#${FILTER_DESCRIPTION_ID}`).val("");
      $(`#${FILTER_METHOD_ID}`).val("");
      $(`#${FILTER_AMOUNT_ID}`).val("");
      $(`#${FILTER_STATUS_ID}`).val("");
      cargarMovimientos();
    });

    $("#btn_nuevo_movimiento").on("click", () => {
      window.location.href = `${window.location.origin}/frontend-inventario-pme/finanzas`;
    });

    // Abrir modal de reverso
    $(document).on("click", ".btn-reversar", function () {
      const movId = $(this).data("id");
      $("#rev_movimiento_id").val(movId);
      $("#rev_motivo").val("");
      $("#modalReversarMovimiento").modal("show");
    });

    // Confirmar reverso
    $("#formReversarMovimiento").on("submit", async function (e) {
      e.preventDefault();
      const movId = $("#rev_movimiento_id").val();
      const motivo = $("#rev_motivo").val().trim();

      if (!motivo) {
        NotificationService.warning("Por favor ingrese una justificación para el reverso.");
        return;
      }

      $("#btn_confirmar_reverso").prop("disabled", true).text("Reversando...");

      try {
        await FinanzasService.reversarMovimiento(movId, motivo);
        NotificationService.success("Movimiento reversado y contra-asiento generado correctamente.");
        $("#modalReversarMovimiento").modal("hide");
        cargarMovimientos();
      } catch (err) {
        console.error(err);
        const msg = err.response?.data?.message || "No fue posible reversar el movimiento.";
        NotificationService.error(msg);
      } finally {
        $("#btn_confirmar_reverso").prop("disabled", false).text("Confirmar Reverso");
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
      cargarMovimientos();
    },
  };
})();

export default MovimientosController;