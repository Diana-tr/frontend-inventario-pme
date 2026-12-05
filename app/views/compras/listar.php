<?php

require_once __DIR__ . '/../../config/app.php';
require_once __DIR__ . '/../layouts/head.php';
?>

<style>
    /* Ocultar únicamente el buscador nativo de DataTables */
    .dataTables_filter {
        display: none !important;
    }
</style>

<!-- Select2 CSS -->
<link rel="stylesheet" href="<?php echo $URL; ?>/public/assets/vendor/AdminLTE-3.2.0/plugins/select2/css/select2.min.css">
<link rel="stylesheet" href="<?php echo $URL; ?>/public/assets/vendor/AdminLTE-3.2.0/plugins/select2-bootstrap4-theme/select2-bootstrap4.min.css">

<body class="hold-transition sidebar-mini layout-fixed">
    <div class="wrapper">

        <!-- Preloader -->
        <div class="preloader flex-column justify-content-center align-items-center">
            <img class="animation__shake" src="<?php echo $URL; ?>/public/assets/img/logo-pme.png" alt="Logo inventario PME" height="60" width="60">
        </div>

        <!-- Módulos Layout -->
        <?php
        require_once __DIR__ . '/../layouts/navbar.php';
        require_once __DIR__ . '/../layouts/sidebar.php';
        ?>

        <!-- Content Wrapper. Contains page content -->
        <div class="content-wrapper">
            <!-- Header de la página -->
            <div class="content-header">
                <div class="container-fluid">
                    <div class="row mb-2">
                        <div class="col-sm-6">
                            <h1 class="m-0"><i class="fas fa-shopping-basket mr-2"></i>Gestión de Compras</h1>
                        </div>
                        <div class="col-sm-6">
                            <ol class="breadcrumb float-sm-right">
                                <li class="breadcrumb-item"><a href="<?php echo $URL; ?>/dashboard">Inicio</a></li>
                                <li class="breadcrumb-item active">Compras</li>
                            </ol>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Contenido Principal -->
            <section class="content">
                <div class="container-fluid">
                    <div class="row">
                        <div class="col-12">
                            <div class="card card-outline card-primary shadow-sm">
                                <div class="card-header d-flex align-items-center">
                                    <h3 class="card-title font-weight-bold">Historial de Compras</h3>
                                    <div class="card-tools ml-auto">
                                        <a href="<?php echo $URL; ?>/compras/crear" class="btn btn-primary btn-sm" data-permission="purchases.create" data-write-action="true">
                                            <i class="fas fa-plus mr-1"></i> Registrar Nueva Compra
                                        </a>
                                    </div>
                                </div>

                                <!-- Barra de Filtros: N° Compra, Proveedor, Fecha, Subtotal, Total, Estado y Acciones -->
                                <div class="px-3 pt-3 pb-2 bg-light border-bottom">
                                    <div class="form-row align-items-end">
                                        <div class="col-xl-2 col-lg-3 col-md-4 col-sm-6 mb-2">
                                            <label for="filtro_numero_compra" class="small font-weight-bold text-muted mb-1 text-nowrap">N° Compra</label>
                                            <input type="text" id="filtro_numero_compra" class="form-control form-control-sm" placeholder="Ej: #8">
                                        </div>

                                        <div class="col-xl-2 col-lg-3 col-md-4 col-sm-6 mb-2">
                                            <label for="filtro_proveedor" class="small font-weight-bold text-muted mb-1 text-nowrap">Proveedor</label>
                                            <select id="filtro_proveedor" class="form-control form-control-sm select2" style="width: 100%;">
                                                <option value="">Todos los proveedores</option>
                                            </select>
                                        </div>

                                        <div class="col-xl-2 col-lg-3 col-md-4 col-sm-6 mb-2">
                                            <label for="filtro_fecha" class="small font-weight-bold text-muted mb-1 text-nowrap">Fecha</label>
                                            <input type="date" id="filtro_fecha" class="form-control form-control-sm">
                                        </div>

                                        <div class="col-xl-1 col-lg-3 col-md-4 col-sm-6 mb-2">
                                            <label for="filtro_subtotal" class="small font-weight-bold text-muted mb-1 text-nowrap">Subtotal</label>
                                            <input type="text" id="filtro_subtotal" class="form-control form-control-sm" inputmode="decimal" placeholder="Ej: 25000">
                                        </div>

                                        <div class="col-xl-1 col-lg-3 col-md-4 col-sm-6 mb-2">
                                            <label for="filtro_total" class="small font-weight-bold text-muted mb-1 text-nowrap">Total</label>
                                            <input type="text" id="filtro_total" class="form-control form-control-sm" inputmode="decimal" placeholder="Ej: 25000">
                                        </div>

                                        <div class="col-xl-2 col-lg-3 col-md-4 col-sm-6 mb-2">
                                            <label for="filtro_estado" class="small font-weight-bold text-muted mb-1 text-nowrap">Estado</label>
                                            <select id="filtro_estado" class="form-control form-control-sm">
                                                <option value="">Todos</option>
                                                <option value="UNPAID">Por Pagar</option>
                                                <option value="COMPLETED">Completada</option>
                                                <option value="PAID">Pagada</option>
                                            </select>
                                        </div>

                                        <div class="col-xl-2 col-lg-3 col-md-12 col-sm-12 mb-2 d-flex align-items-end">
                                            <button type="button" id="btn_aplicar_filtros_compras" class="btn btn-primary btn-sm font-weight-bold flex-fill mr-1 text-nowrap">
                                                <i class="fas fa-filter mr-1"></i> Filtrar
                                            </button>
                                            <button type="button" id="btn_limpiar_filtros_compras" class="btn btn-outline-secondary btn-sm" title="Limpiar filtros">
                                                <i class="fas fa-undo"></i>
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                <div class="card-body">
                                    <table id="tbl_Compras" class="table table-bordered table-striped table-hover responsive nowrap" width="100%">
                                        <thead class="bg-dark text-white">
                                            <tr>
                                                <th class="text-center" style="width: 50px;">N°</th>
                                                <th>N° Compra</th>
                                                <th>Proveedor</th>
                                                <th>Fecha</th>
                                                <th>Subtotal</th>
                                                <th>Total</th>
                                                <th class="text-center">Estado</th>
                                                <th class="text-center" style="width: 170px;">Acciones</th>
                                            </tr>
                                        </thead>
                                        <tbody id="tablaComprasBody">
                                        </tbody>
                                    </table>
                                </div>
                                <!-- /.card-body -->
                            </div>
                            <!-- /.card -->
                        </div>
                    </div>
                </div>
            </section>
        </div>

        <?php
        require_once __DIR__ . '/../layouts/control-sidebar.php';
        require_once __DIR__ . '/../layouts/footer.php';
        ?>

    </div>

    <!-- Modal Ver Detalles de Compra -->
    <div class="modal fade" id="modalDetalleCompra" tabindex="-1" role="dialog" aria-labelledby="modalDetalleCompraLabel" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered modal-xl" role="document">
            <div class="modal-content">
                <div class="modal-header bg-info text-white">
                    <h5 class="modal-title" id="modalDetalleCompraLabel">
                        <i class="fas fa-shopping-basket mr-2"></i>Información Detallada de la Compra
                    </h5>
                    <button type="button" class="close text-white" data-dismiss="modal" aria-label="Close">
                        <span aria-hidden="true">×</span>
                    </button>
                </div>

                <div class="modal-body">
                    <div id="purchase_modal_loader" class="text-center py-5">
                        <div class="spinner-border text-info" role="status" style="width: 3rem; height: 3rem;">
                            <span class="sr-only">Cargando...</span>
                        </div>
                        <p class="mt-2 text-muted font-weight-bold">Obteniendo información del servidor...</p>
                    </div>

                    <div id="purchase_modal_content" style="display: none;">
                        <div class="row mb-4">
                            <div class="col-md-4 border-right">
                                <h6 class="font-weight-bold text-uppercase text-muted border-bottom pb-2 mb-3">
                                    <i class="fas fa-info-circle mr-1"></i> Datos de Compra
                                </h6>
                                <p class="mb-1"><strong class="text-dark">ID Compra:</strong> #<span id="detail_purchase_id"></span></p>
                                <p class="mb-1"><strong class="text-dark">Fecha Emisión:</strong> <span id="detail_issue_date"></span></p>
                                <p class="mb-1"><strong class="text-dark">Estado:</strong> <span id="detail_status_badge"></span></p>
                                <p class="mb-1"><strong class="text-dark">Notas:</strong> <span id="detail_notes"></span></p>
                            </div>

                            <div class="col-md-4 border-right">
                                <h6 class="font-weight-bold text-uppercase text-muted border-bottom pb-2 mb-3">
                                    <i class="fas fa-truck mr-1"></i> Proveedor
                                </h6>
                                <p class="mb-1 font-weight-bold text-primary" id="detail_supplier_name">---</p>
                                <p class="mb-1"><strong class="text-dark">NIT/CC:</strong> <span id="detail_supplier_document"></span></p>
                                <p class="mb-1"><strong class="text-dark">Correo:</strong> <span id="detail_supplier_email"></span></p>
                                <p class="mb-1"><strong class="text-dark">Teléfono:</strong> <span id="detail_supplier_phone"></span></p>
                            </div>

                            <div class="col-md-4">
                                <h6 class="font-weight-bold text-uppercase text-muted border-bottom pb-2 mb-3">
                                    <i class="fas fa-file-invoice-dollar mr-1"></i> Resumen y Factura
                                </h6>
                                <div class="bg-light p-3 rounded">
                                    <div class="d-flex justify-content-between mb-1">
                                        <span>Subtotal:</span>
                                        <strong id="detail_subtotal"></strong>
                                    </div>
                                    <div class="d-flex justify-content-between mb-2">
                                        <span class="font-weight-bold text-lg">Total:</span>
                                        <strong class="text-lg text-success" id="detail_total"></strong>
                                    </div>
                                    <hr class="my-2">
                                    <div class="d-flex justify-content-between mb-1">
                                        <span class="small text-muted font-weight-bold">Total Pagado:</span>
                                        <strong class="text-success" id="detail_total_paid">$0.00</strong>
                                    </div>
                                    <div class="d-flex justify-content-between mb-1">
                                        <span class="small text-muted font-weight-bold">Saldo Pendiente:</span>
                                        <strong class="text-danger font-weight-bold" id="detail_pending_balance">$0.00</strong>
                                    </div>
                                    <div class="d-flex justify-content-between align-items-center mt-2">
                                        <span class="small text-muted font-weight-bold">Estado de Pago:</span>
                                        <span id="detail_payment_badge"></span>
                                    </div>
                                </div>

                                <div class="mt-3" id="detail_invoice_section"></div>
                            </div>
                        </div>

                        <h6 class="font-weight-bold text-uppercase text-muted border-bottom pb-2 mb-3">
                            <i class="fas fa-box-open mr-1"></i> Productos Recibidos
                        </h6>
                        <div class="table-responsive">
                            <table class="table table-sm table-striped table-bordered text-center">
                                <thead class="bg-secondary text-white">
                                    <tr>
                                        <th>Código</th>
                                        <th>Producto</th>
                                        <th>Cantidad</th>
                                        <th>Precio Unit.</th>
                                        <th>Subtotal</th>
                                    </tr>
                                </thead>
                                <tbody id="detail_products_body"></tbody>
                            </table>
                        </div>
                    </div>
                </div>

                <div class="modal-footer bg-light">
                    <div id="purchase_action_buttons" class="mr-auto"></div>
                    <button type="button" class="btn btn-secondary btn-sm" data-dismiss="modal">Cerrar</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal Visualizar Factura -->
    <div class="modal fade" id="modalVisualizarFactura" tabindex="-1" role="dialog" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered modal-lg" role="document">
            <div class="modal-content">
                <div class="modal-header bg-dark text-white">
                    <h5 class="modal-title"><i class="fas fa-file-invoice mr-2"></i>Factura: <span id="factura_modal_number"></span></h5>
                    <button type="button" class="close text-white" data-dismiss="modal" aria-label="Close">
                        <span aria-hidden="true">×</span>
                    </button>
                </div>
                <div class="modal-body">
                    <div id="factura_modal_loader" class="text-center py-4">
                        <div class="spinner-border text-info" role="status"></div>
                    </div>
                    <div id="factura_modal_content" style="display:none;">
                        <div id="factura_modal_header_template" class="w-100 mb-3"></div>
                        <div class="row mb-3">
                            <div class="col-sm-6">
                                <strong>Fecha Emisión:</strong> <span id="factura_modal_date"></span><br>
                                <strong>Estado Documento:</strong> <span id="factura_modal_status"></span><br>
                                <strong>Estado Financiero:</strong> <span id="factura_modal_payment_status"></span><br>
                            </div>
                            <div class="col-sm-6 text-right">
                                <strong>Compra Asociada:</strong> #<span id="factura_modal_purchase"></span>
                            </div>
                        </div>
                        <div class="table-responsive">
                            <table class="table table-sm table-bordered">
                                <thead class="bg-light">
                                    <tr>
                                        <th>Producto</th>
                                        <th class="text-center">Cant.</th>
                                        <th class="text-right">Precio Unit.</th>
                                        <th class="text-right">Subtotal</th>
                                    </tr>
                                </thead>
                                <tbody id="factura_modal_items"></tbody>
                                <tfoot>
                                    <tr>
                                        <th colspan="3" class="text-right">Subtotal:</th>
                                        <th class="text-right" id="factura_modal_subtotal"></th>
                                    </tr>
                                    <tr>
                                        <th colspan="3" class="text-right text-success">Total:</th>
                                        <th class="text-right text-success" id="factura_modal_total"></th>
                                    </tr>
                                    <tr id="factura_modal_row_paid" style="display: none;">
                                        <th colspan="3" class="text-right text-muted small">Total Pagado:</th>
                                        <th class="text-right text-success small font-weight-bold" id="factura_modal_total_paid">$0.00</th>
                                    </tr>
                                    <tr id="factura_modal_row_pending" style="display: none;">
                                        <th colspan="3" class="text-right text-muted small">Saldo Pendiente:</th>
                                        <th class="text-right text-danger small font-weight-bold" id="factura_modal_pending_balance">$0.00</th>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                        <div class="mt-3">
                            <strong>Observaciones:</strong>
                            <p id="factura_modal_notes" class="text-muted"></p>
                        </div>
                        <div id="factura_modal_footer_template" class="w-100 mt-4"></div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-dismiss="modal">Cerrar</button>
                    <button type="button" class="btn btn-info btn-print-invoice-modal" data-id=""><i class="fas fa-print mr-1"></i> Imprimir</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Modal Registrar Pago a Proveedor -->
    <div class="modal fade" id="modalPagarCompra" tabindex="-1" role="dialog" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered" role="document">
            <div class="modal-content border-0 shadow-lg" style="border-radius: 12px;">
                <form id="form_pagar_compra" data-write-action="true">
                    <div class="modal-header border-0 py-3 text-white" style="background-color: #059669; border-radius: 12px 12px 0 0;">
                        <h5 class="modal-title font-weight-bold"><i class="fas fa-hand-holding-usd mr-2"></i>Registrar Pago a Proveedor</h5>
                        <button type="button" class="close text-white" data-dismiss="modal" aria-label="Close">
                            <span aria-hidden="true">×</span>
                        </button>
                    </div>
                    <div class="modal-body p-4">
                        <input type="hidden" id="pay_purchase_id">

                        <div class="alert p-3 mb-3 border-0 shadow-sm" style="background-color: #F0FDF4; border-radius: 8px;">
                            <div class="d-flex justify-content-between mb-1">
                                <span class="small text-muted font-weight-bold">Total Compra:</span>
                                <strong id="pay_total_display" class="text-dark">$0.00</strong>
                            </div>
                            <div class="d-flex justify-content-between mb-1">
                                <span class="small text-muted font-weight-bold">Total Pagado:</span>
                                <strong id="pay_paid_display" class="text-success">$0.00</strong>
                            </div>
                            <div class="d-flex justify-content-between">
                                <span class="small text-muted font-weight-bold">Saldo Pendiente:</span>
                                <strong id="pay_pending_display" class="text-danger h6 mb-0">$0.00</strong>
                            </div>
                        </div>

                        <div class="form-group">
                            <label class="font-weight-bold small text-uppercase" style="color: #1E293B;">Monto a Pagar</label>
                            <div class="input-group">
                                <div class="input-group-prepend"><span class="input-group-text bg-light border-right-0 font-weight-bold">$</span></div>
                                <input type="number" class="form-control border-left-0 font-weight-bold" id="pay_amount" min="0.01" step="0.01" required>
                            </div>
                        </div>

                        <div id="pay_cash_warning" class="alert alert-warning py-2 px-3 mb-3 border-0 shadow-sm" style="display: none; border-radius: 8px; font-size: 0.88rem; background-color: #FEF3C7; color: #92400E;">
                            <i class="fas fa-exclamation-triangle mr-2"></i>
                            <strong>Caja Cerrada:</strong> No hay un turno de caja abierto para registrar egresos en efectivo. Si deseas pagar ahora, selecciona <strong>Transferencia Bancaria</strong> o <strong>Tarjeta</strong>, o abre una sesión de caja.
                        </div>

                        <div class="form-group">
                            <label class="font-weight-bold small text-uppercase" style="color: #1E293B;">Método de Pago</label>
                            <select class="form-control" id="pay_method" required>
                                <option value="CASH">Efectivo (Egreso de Caja Chica / Turno Activo)</option>
                                <option value="TRANSFER">Transferencia Bancaria</option>
                                <option value="CARD">Tarjeta de Débito / Crédito Corporativa</option>
                                <option value="OTHER">Otro Medio</option>
                            </select>
                            <small class="form-text text-muted" id="pay_method_help">El pago en efectivo afectará directamente la gaveta de caja del turno activo.</small>

                            <div id="pay_cash_drawer_box" class="p-2 mt-2 rounded d-flex justify-content-between align-items-center" style="background-color: #F1F5F9; border: 1px solid #CBD5E1; font-size: 0.88rem; display: none;">
                                <span><i class="fas fa-cash-register text-primary mr-1"></i> Efectivo disponible en gaveta:</span>
                                <strong id="pay_drawer_cash_display" class="text-dark font-weight-bold">$0.00</strong>
                            </div>

                            <div id="pay_insufficient_cash_alert" class="alert alert-danger py-2 px-3 mt-2 mb-0 border-0 shadow-sm" style="display: none; border-radius: 8px; font-size: 0.85rem; background-color: #FEE2E2; color: #991B1B;">
                                <i class="fas fa-exclamation-circle mr-1"></i>
                                <strong>Efectivo insuficiente:</strong> La caja solo dispone de <strong id="insufficient_cash_amount">$0.00</strong>. Para cubrir el monto total selecciona <strong>Transferencia</strong>, <strong>Tarjeta</strong> o realiza un pago parcial.
                            </div>
                        </div>

                        <div class="form-group">
                            <label class="font-weight-bold small text-uppercase text-muted">Referencia / Comprobante (Opcional)</label>
                            <input type="text" class="form-control" id="pay_reference" placeholder="Ej: REC-992, TRANSF-5544...">
                        </div>

                        <div class="form-group mb-0">
                            <label class="font-weight-bold small text-uppercase text-muted">Observaciones (Opcional)</label>
                            <textarea class="form-control" id="pay_notes" rows="2" placeholder="Observaciones adicionales..."></textarea>
                        </div>
                    </div>
                    <div class="modal-footer border-0 bg-light py-3" style="border-radius: 0 0 12px 12px;">
                        <button type="button" class="btn btn-secondary font-weight-bold px-4" data-dismiss="modal">Cancelar</button>
                        <button type="submit" class="btn btn-success font-weight-bold px-4 shadow-sm" style="background-color: #059669; border: none;" data-write-action="true"><i class="fas fa-check mr-1"></i> Confirmar Pago</button>
                    </div>
                </form>
            </div>
        </div>
    </div>

    <!-- Modal Historial de Pagos de Compra -->
    <div class="modal fade" id="modalHistorialPagosCompra" tabindex="-1" role="dialog" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered modal-lg" role="document">
            <div class="modal-content border-0 shadow-lg" style="border-radius: 12px;">
                <div class="modal-header border-0 py-3 text-white bg-info" style="border-radius: 12px 12px 0 0;">
                    <h5 class="modal-title font-weight-bold"><i class="fas fa-receipt mr-2"></i>Historial de Pagos - Compra #<span id="historial_compra_id"></span></h5>
                    <button type="button" class="close text-white" data-dismiss="modal" aria-label="Close">
                        <span aria-hidden="true">×</span>
                    </button>
                </div>
                <div class="modal-body p-4">
                    <div class="row mb-3">
                        <div class="col-md-4 text-center border-right">
                            <span class="small text-muted font-weight-bold text-uppercase">Total Compra</span>
                            <h5 id="historial_total_compra" class="font-weight-bold text-dark mt-1">$0.00</h5>
                        </div>
                        <div class="col-md-4 text-center border-right">
                            <span class="small text-muted font-weight-bold text-uppercase">Total Pagado</span>
                            <h5 id="historial_total_pagado" class="font-weight-bold text-success mt-1">$0.00</h5>
                        </div>
                        <div class="col-md-4 text-center">
                            <span class="small text-muted font-weight-bold text-uppercase">Saldo Pendiente</span>
                            <h5 id="historial_saldo_pendiente" class="font-weight-bold text-danger mt-1">$0.00</h5>
                        </div>
                    </div>
                    <div class="table-responsive">
                        <table class="table table-sm table-striped table-bordered text-center mb-0">
                            <thead class="bg-light">
                                <tr>
                                    <th>Fecha</th>
                                    <th>Método</th>
                                    <th>Monto</th>
                                    <th>Referencia</th>
                                    <th>Estado</th>
                                    <th>Notas</th>
                                </tr>
                            </thead>
                            <tbody id="historial_pagos_body"></tbody>
                        </table>
                    </div>
                </div>
                <div class="modal-footer border-0 bg-light py-2" style="border-radius: 0 0 12px 12px;">
                    <button type="button" class="btn btn-secondary btn-sm font-weight-bold px-4" data-dismiss="modal">Cerrar</button>
                </div>
            </div>
        </div>
    </div>

    <!-- Select2 JS -->
    <script src="<?php echo $URL; ?>/public/assets/vendor/AdminLTE-3.2.0/plugins/select2/js/select2.full.min.js"></script>

    <!-- Script de inicialización -->
    <script type="module">
        import App from "<?php echo $URL; ?>/public/assets/js/core/app.js";
        import CompraListController from "<?php echo $URL; ?>/public/assets/js/controllers/compra/listar.js";

        document.addEventListener("DOMContentLoaded", async () => {
            await App.bootstrap();
            CompraListController.init();
        });
    </script>
</body>
</html>