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
                            <h1 class="m-0"><i class="fas fa-file-invoice-dollar mr-2"></i>Facturas de Compras</h1>
                        </div>
                        <div class="col-sm-6">
                            <ol class="breadcrumb float-sm-right">
                                <li class="breadcrumb-item"><a href="<?php echo $URL; ?>/dashboard">Inicio</a></li>
                                <li class="breadcrumb-item"><a href="<?php echo $URL; ?>/compras">Compras</a></li>
                                <li class="breadcrumb-item active">Facturas</li>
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
                                    <h3 class="card-title font-weight-bold">Historial de Facturas</h3>
                                </div>

                                <!-- Barra de Filtros: N° Factura, Compra Relacionada, Fecha de Emisión, Subtotal, Total, Estado y Acciones -->
                                <div class="px-3 pt-3 pb-2 bg-light border-bottom">
                                    <div class="form-row align-items-end">
                                        <div class="col-xl-2 col-lg-3 col-md-4 col-sm-6 mb-2">
                                            <label for="filtro_numero_factura" class="small font-weight-bold text-muted mb-1 text-nowrap">N° Factura</label>
                                            <input type="text" id="filtro_numero_factura" class="form-control form-control-sm" placeholder="Ej: FAC-CMP-000008">
                                        </div>

                                        <div class="col-xl-2 col-lg-3 col-md-4 col-sm-6 mb-2">
                                            <label for="filtro_compra_relacionada" class="small font-weight-bold text-muted mb-1 text-nowrap">Compra Relacionada</label>
                                            <input type="text" id="filtro_compra_relacionada" class="form-control form-control-sm" placeholder="Ej: Compra #8">
                                        </div>

                                        <div class="col-xl-2 col-lg-3 col-md-4 col-sm-6 mb-2">
                                            <label for="filtro_fecha_emision" class="small font-weight-bold text-muted mb-1 text-nowrap">Fecha de Emisión</label>
                                            <input type="date" id="filtro_fecha_emision" class="form-control form-control-sm">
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
                                                <option value="ISSUED">Emitida</option>
                                                <option value="DRAFT">Borrador</option>
                                                <option value="CANCELLED">Anulada</option>
                                            </select>
                                        </div>

                                        <div class="col-xl-2 col-lg-3 col-md-12 col-sm-12 mb-2 d-flex align-items-end">
                                            <button type="button" id="btn_aplicar_filtros_facturas" class="btn btn-primary btn-sm font-weight-bold flex-fill mr-1 text-nowrap">
                                                <i class="fas fa-filter mr-1"></i> Filtrar
                                            </button>
                                            <button type="button" id="btn_limpiar_filtros_facturas" class="btn btn-outline-secondary btn-sm" title="Limpiar filtros">
                                                <i class="fas fa-undo"></i>
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                <div class="card-body">
                                    <table id="tbl_FacturasCompras" class="table table-bordered table-striped table-hover responsive nowrap" width="100%">
                                        <thead class="bg-dark text-white">
                                            <tr>
                                                <th>N° Factura</th>
                                                <th>Compra Relacionada</th>
                                                <th>Fecha de Emisión</th>
                                                <th>Subtotal</th>
                                                <th>Total</th>
                                                <th class="text-center">Estado</th>
                                                <th class="text-center" style="width: 170px;">Acciones</th>
                                            </tr>
                                        </thead>
                                        <tbody id="tablaFacturasBody">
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
                    <!-- loader -->
                    <div id="factura_modal_loader" class="text-center py-4">
                        <div class="spinner-border text-info" role="status"></div>
                    </div>
                    <!-- content -->
                    <div id="factura_modal_content" style="display:none;">
                        
                        <!-- Template Header -->
                        <div id="factura_modal_header_template" class="w-100 mb-3"></div>

                        <div class="row mb-3">
                            <div class="col-sm-6">
                                <strong>Fecha Emisión:</strong> <span id="factura_modal_date"></span><br>
                                <strong>Estado:</strong> <span id="factura_modal_status"></span><br>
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
                                </tfoot>
                            </table>
                        </div>
                        <div class="mt-3">
                            <strong>Observaciones:</strong>
                            <p id="factura_modal_notes" class="text-muted"></p>
                        </div>
                        
                        <!-- Template Footer -->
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

    <!-- Select2 JS -->
    <script src="<?php echo $URL; ?>/public/assets/vendor/AdminLTE-3.2.0/plugins/select2/js/select2.full.min.js"></script>

    <!-- Script de inicialización -->
    <script src="<?php echo $URL; ?>/public/assets/js/utils/DocumentTemplateRenderer.js"></script>
    <script type="module">
        import App from "<?php echo $URL; ?>/public/assets/js/core/app.js";
        import FacturaCompraController from "<?php echo $URL; ?>/public/assets/js/controllers/compra/facturas.js";

        document.addEventListener("DOMContentLoaded", async () => {
            await App.bootstrap();
            FacturaCompraController.init();
        });
    </script>
</body>
</html>