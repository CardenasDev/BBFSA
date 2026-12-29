import { Routes } from '@angular/router';
import {
  authGuard,
  guestGuard,
  passwordChangeGuard,
  permissionGuard,
} from './core/guards/auth.guards';
import { AdminLayoutComponent } from './layout/admin-layout.component';
import { BloquesListComponent } from './features/proyecciones/bloques-list.component';
import { BloqueFormComponent } from './features/proyecciones/bloque-form.component';
import { VariedadesListComponent } from './features/proyecciones/variedades-list.component';
import { VariedadFormComponent } from './features/proyecciones/variedad-form.component';
import { SemanasListComponent } from './features/proyecciones/semanas-list.component';
import { SemanaFormComponent } from './features/proyecciones/semana-form.component';
import { SemanaDetalleComponent } from './features/proyecciones/semana-detalle.component';
import { MuestraCapturaComponent } from './features/proyecciones/muestra-captura.component';
import { ProyeccionGraficoComponent } from './features/proyecciones/proyeccion-grafico.component';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'admin/contracting/contracts/:employeeContractId/print',
    canActivate: [authGuard, permissionGuard],
    data: { permissions: ['CONTRATACION_VER'] },
    loadComponent: () =>
      import('./contracts/pages/contract-print.component').then((m) => m.ContractPrintComponent),
  },
  {
    path: 'admin/trainings/commitments/:commitmentId/print',
    canActivate: [authGuard, permissionGuard],
    data: { permissions: ['CAPACITACIONES_COMPROMISOS'] },
    loadComponent: () =>
      import('./features/trainings/training-commitment-print.component').then(
        (m) => m.TrainingCommitmentPrintComponent,
      ),
  },
  {
    path: 'admin',
    canActivate: [authGuard],
    canActivateChild: [passwordChangeGuard],
    component: AdminLayoutComponent,
    children: [
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
      },
      {
        path: 'applicants',
        canActivate: [permissionGuard],
        data: { permissions: ['ASPIRANTES_VER'] },
        loadComponent: () =>
          import('./features/applicants/applicants-list.component').then(
            (m) => m.ApplicantsListComponent,
          ),
      },
      {
        path: 'applicants/create',
        canActivate: [permissionGuard],
        data: { permissions: ['ASPIRANTES_CREAR'] },
        loadComponent: () =>
          import('./features/applicants/applicant-form.component').then(
            (m) => m.ApplicantFormComponent,
          ),
      },
      {
        path: 'applicants/:applicantId',
        canActivate: [permissionGuard],
        data: { permissions: ['ASPIRANTES_VER'] },
        loadComponent: () =>
          import('./features/applicants/applicant-detail.component').then(
            (m) => m.ApplicantDetailComponent,
          ),
      },
      {
        path: 'applicants/:applicantId/edit',
        canActivate: [permissionGuard],
        data: { permissions: ['ASPIRANTES_EDITAR'] },
        loadComponent: () =>
          import('./features/applicants/applicant-form.component').then(
            (m) => m.ApplicantFormComponent,
          ),
      },
      {
        path: 'applicants/:applicantId/documents',
        canActivate: [permissionGuard],
        data: { permissions: ['ASPIRANTES_DOCUMENTOS_VER'] },
        loadComponent: () =>
          import('./features/applicants/applicant-documents.component').then(
            (m) => m.ApplicantDocumentsComponent,
          ),
      },
      {
        path: 'applicants/:applicantId/history',
        canActivate: [permissionGuard],
        data: { permissions: ['ASPIRANTES_VER'] },
        loadComponent: () =>
          import('./features/applicants/applicant-history.component').then(
            (m) => m.ApplicantHistoryComponent,
          ),
      },
      {
        path: 'applicants/:applicantId/convert',
        canActivate: [permissionGuard],
        data: { permissions: ['ASPIRANTES_CONVERTIR_EMPLEADO'] },
        loadComponent: () =>
          import('./features/applicants/applicant-convert.component').then(
            (m) => m.ApplicantConvertComponent,
          ),
      },
      {
        path: 'employees',
        canActivate: [permissionGuard],
        data: { permissions: ['EMPLEADOS_LISTAR', 'EMPLEADOS_VER'] },
        loadComponent: () =>
          import('./features/employees/employees.component').then((m) => m.EmployeesComponent),
      },
      {
        path: 'employees/kpi',
        canActivate: [permissionGuard],
        data: { permissions: ['EMPLEADOS_KPI_VER'] },
        loadComponent: () =>
          import('./features/employees/kpi/kpi.component').then((m) => m.KpiComponent),
      },
      {
        path: 'bulk-load',
        canActivate: [permissionGuard],
        data: { permissions: ['EMPLEADOS_VER', 'EMPLEADOS_CREAR'] },
        loadComponent: () =>
          import('./features/bulk-load/bulk-load.component').then((m) => m.BulkLoadComponent),
      },
      {
        path: 'bulk-load/employees',
        canActivate: [permissionGuard],
        data: { permissions: ['EMPLEADOS_VER', 'EMPLEADOS_CREAR'] },
        loadComponent: () =>
          import('./features/bulk-load/employee-bulk-load.component').then(
            (m) => m.EmployeeBulkLoadComponent,
          ),
      },
      {
        path: 'tools',
        canActivate: [permissionGuard],
        data: { permissions: ['HERRAMIENTAS_LISTAR'] },
        loadComponent: () =>
          import('./features/tools/tools.component').then((m) => m.ToolsComponent),
      },
      {
        path: 'tool-deliveries',
        canActivate: [permissionGuard],
        data: { permissions: ['HERRAMIENTAS_LISTAR'] },
        loadComponent: () =>
          import('./features/tools/tool-deliveries.component').then(
            (m) => m.ToolDeliveriesComponent,
          ),
      },
      {
        path: 'tool-deliveries/create',
        canActivate: [permissionGuard],
        data: { permissions: ['HERRAMIENTAS_ENTREGAR'] },
        loadComponent: () =>
          import('./features/tools/tool-delivery-create.component').then(
            (m) => m.ToolDeliveryCreateComponent,
          ),
      },
      {
        path: 'tool-deliveries/:id',
        canActivate: [permissionGuard],
        data: { permissions: ['HERRAMIENTAS_LISTAR'] },
        loadComponent: () =>
          import('./features/tools/tool-delivery-detail.component').then(
            (m) => m.ToolDeliveryDetailComponent,
          ),
      },
      {
        path: 'my-tool-deliveries',
        canActivate: [permissionGuard],
        data: { permissions: ['HERRAMIENTAS_MIS_ENTREGAS_VER'] },
        loadComponent: () =>
          import('./features/tools/my-tool-deliveries.component').then(
            (m) => m.MyToolDeliveriesComponent,
          ),
      },
      {
        path: 'my-tool-deliveries/:id',
        canActivate: [permissionGuard],
        data: { permissions: ['HERRAMIENTAS_MIS_ENTREGAS_VER'] },
        loadComponent: () =>
          import('./features/tools/my-tool-delivery-detail.component').then(
            (m) => m.MyToolDeliveryDetailComponent,
          ),
      },
      {
        path: 'dotations/my-sizes',
        canActivate: [permissionGuard],
        data: { permissions: ['DOTACIONES_MIS_TALLAS_VER'] },
        loadComponent: () =>
          import('./features/dotations/my-sizes.component').then((m) => m.MyDotationSizesComponent),
      },
      {
        path: 'dotations/my-deliveries',
        canActivate: [permissionGuard],
        data: { permissions: ['DOTACIONES_MIS_ENTREGAS_VER'] },
        loadComponent: () =>
          import('./features/dotations/my-deliveries.component').then(
            (m) => m.MyDotationDeliveriesComponent,
          ),
      },
      {
        path: 'dotations/employees',
        canActivate: [permissionGuard],
        data: { permissions: ['DOTACIONES_ADMIN_VER'] },
        loadComponent: () =>
          import('./features/dotations/dotation-employees.component').then(
            (m) => m.DotationEmployeesComponent,
          ),
      },
      {
        path: 'dotations/employees/:employeeId/history',
        canActivate: [permissionGuard],
        data: { permissions: ['DOTACIONES_EMPLEADO_VER'] },
        loadComponent: () =>
          import('./features/dotations/employee-history.component').then(
            (m) => m.EmployeeDotationHistoryComponent,
          ),
      },
      {
        path: 'dotations/employees/:employeeId/sizes',
        canActivate: [permissionGuard],
        data: { permissions: ['DOTACIONES_EMPLEADO_VER'] },
        loadComponent: () =>
          import('./features/dotations/employee-sizes.component').then(
            (m) => m.EmployeeDotationSizesComponent,
          ),
      },
      {
        path: 'dotations/deliveries',
        canActivate: [permissionGuard],
        data: { permissions: ['DOTACIONES_ENTREGAS_VER'] },
        loadComponent: () =>
          import('./features/dotations/deliveries.component').then(
            (m) => m.DotationDeliveriesComponent,
          ),
      },
      {
        path: 'dotations/deliveries/create',
        canActivate: [permissionGuard],
        data: { permissions: ['DOTACIONES_ENTREGAS_CREAR'] },
        loadComponent: () =>
          import('./features/dotations/delivery-create.component').then(
            (m) => m.DotationDeliveryCreateComponent,
          ),
      },
      {
        path: 'dotations/deliveries/:deliveryId',
        canActivate: [permissionGuard],
        data: { permissions: ['DOTACIONES_ENTREGAS_VER'] },
        loadComponent: () =>
          import('./features/dotations/delivery-detail.component').then(
            (m) => m.DotationDeliveryDetailComponent,
          ),
      },
      {
        path: 'returns',
        canActivate: [permissionGuard],
        data: { permissions: ['DEVOLUCIONES_VER'] },
        loadComponent: () =>
          import('./features/returns/returns.component').then((m) => m.ReturnsComponent),
      },
      {
        path: 'returns/create',
        canActivate: [permissionGuard],
        data: { permissions: ['DEVOLUCIONES_CREAR'] },
        loadComponent: () =>
          import('./features/returns/return-create.component').then((m) => m.ReturnCreateComponent),
      },
      {
        path: 'returns/:id',
        canActivate: [permissionGuard],
        data: { permissions: ['DEVOLUCIONES_VER'] },
        loadComponent: () =>
          import('./features/returns/return-detail.component').then((m) => m.ReturnDetailComponent),
      },
      {
        path: 'novelties', canActivate: [permissionGuard], data: { permissions: ['NOVEDADES_VER'] },
        loadComponent: () => import('./features/novelties/novelties.component').then((m) => m.NoveltiesComponent),
      },
      {
        path: 'novelties/create', canActivate: [permissionGuard], data: { permissions: ['NOVEDADES_CREAR'] },
        loadComponent: () => import('./features/novelties/novelty-form.component').then((m) => m.NoveltyFormComponent),
      },
      {
        path: 'novelties/:id', canActivate: [permissionGuard], data: { permissions: ['NOVEDADES_VER'] },
        loadComponent: () => import('./features/novelties/novelty-detail.component').then((m) => m.NoveltyDetailComponent),
      },
      {
        path: 'retirements', canActivate: [permissionGuard], data: { permissions: ['RETIROS_VER'] },
        loadComponent: () => import('./features/retirements/retirements.component').then((m) => m.RetirementsComponent),
      },
      {
        path: 'retirements/:id', canActivate: [permissionGuard], data: { permissions: ['RETIROS_VER'] },
        loadComponent: () => import('./features/retirements/retirement-detail.component').then((m) => m.RetirementDetailComponent),
      },
      {
        path: 'retirements/:id/certificate', canActivate: [permissionGuard], data: { permissions: ['RETIROS_CERTIFICADO_GENERAR'] },
        loadComponent: () => import('./features/retirements/retirement-certificate.component').then((m) => m.RetirementCertificateComponent),
      },      {
        path: 'notifications', canActivate: [permissionGuard], data: { permissions: ['NOTIFICACIONES_VER'] },
        loadComponent: () => import('./features/notifications/notifications.component').then((m) => m.NotificationsComponent),
      },
      {
        path: 'trainings',
        canActivate: [permissionGuard],
        data: { permissions: ['CAPACITACIONES_VER'] },
        loadComponent: () =>
          import('./features/trainings/training-sessions.component').then(
            (m) => m.TrainingSessionsComponent,
          ),
      },
      {
        path: 'trainings/catalog',
        canActivate: [permissionGuard],
        data: { permissions: ['CAPACITACIONES_VER'] },
        loadComponent: () =>
          import('./features/trainings/training-catalog.component').then(
            (m) => m.TrainingCatalogComponent,
          ),
      },
      {
        path: 'trainings/sessions',
        canActivate: [permissionGuard],
        data: { permissions: ['CAPACITACIONES_VER'] },
        loadComponent: () =>
          import('./features/trainings/training-sessions.component').then(
            (m) => m.TrainingSessionsComponent,
          ),
      },
      {
        path: 'trainings/sessions/:sessionId',
        canActivate: [permissionGuard],
        data: { permissions: ['CAPACITACIONES_VER'] },
        loadComponent: () =>
          import('./features/trainings/training-session-detail.component').then(
            (m) => m.TrainingSessionDetailComponent,
          ),
      },
      {
        path: 'trainings/follow-up',
        canActivate: [permissionGuard],
        data: { permissions: ['CAPACITACIONES_VER', 'CAPACITACIONES_COMPROMISOS'] },
        loadComponent: () =>
          import('./features/trainings/training-follow-up.component').then(
            (m) => m.TrainingFollowUpComponent,
          ),
      },
      {
        path: 'evaluations',
        canActivate: [permissionGuard],
        data: { permissions: ['EVALUACIONES_VER'] },
        loadComponent: () =>
          import('./features/evaluations/evaluation-list.component').then(
            (m) => m.EvaluationListComponent,
          ),
      },
      {
        path: 'evaluations/:id',
        canActivate: [permissionGuard],
        data: { permissions: ['EVALUACIONES_VER'] },
        loadComponent: () =>
          import('./features/evaluations/evaluation-detail.component').then(
            (m) => m.EvaluationDetailComponent,
          ),
      },
      {
        path: 'evaluations/:id/management-panel',
        canActivate: [permissionGuard],
        data: { permissions: ['EVALUACIONES_VER'] },
        loadComponent: () =>
          import('./features/evaluations/evaluation-management-panel.component').then(
            (m) => m.EvaluationManagementPanelComponent,
          ),
      },
      {
        path: 'trainings/my-records',
        canActivate: [permissionGuard],
        data: { permissions: ['CAPACITACIONES_MIS_REGISTROS_VER'] },
        loadComponent: () =>
          import('./features/trainings/my-trainings.component').then((m) => m.MyTrainingsComponent),
      },
      {
        path: 'contracting',
        canActivate: [permissionGuard],
        data: { permissions: ['CONTRATACION_VER'] },
        loadComponent: () =>
          import('./features/contracting/contracting-employees.component').then(
            (m) => m.ContractingEmployeesComponent,
          ),
      },
      {
        path: 'contracting/contracts/:employeeContractId/preview',
        canActivate: [permissionGuard],
        data: { permissions: ['CONTRATACION_VER'] },
        loadComponent: () =>
          import('./contracts/pages/contract-preview.component').then(
            (m) => m.ContractPreviewComponent,
          ),
      },
      {
        path: 'contracting/employees/:employeeId/profile',
        canActivate: [permissionGuard],
        data: { permissions: ['CONTRATACION_VER'] },
        loadComponent: () =>
          import('./features/contracting/contracting-profile.component').then(
            (m) => m.ContractingProfileComponent,
          ),
      },
      {
        path: 'contracting/employees/:employeeId/contracts',
        canActivate: [permissionGuard],
        data: { permissions: ['CONTRATACION_HISTORIAL_VER'] },
        loadComponent: () =>
          import('./features/contracting/contracting-contracts.component').then(
            (m) => m.ContractingContractsComponent,
          ),
      },
      {
        path: 'contracting/employees/:employeeId/social-security',
        canActivate: [permissionGuard],
        data: { permissions: ['CONTRATACION_SEGURIDAD_SOCIAL_VER'] },
        loadComponent: () =>
          import('./features/contracting/contracting-social-security.component').then(
            (m) => m.ContractingSocialSecurityComponent,
          ),
      },
      {
        path: 'contracting/employees/:employeeId/medical-exams',
        canActivate: [permissionGuard],
        data: { permissions: ['CONTRATACION_EXAMENES_VER'] },
        loadComponent: () =>
          import('./features/contracting/contracting-medical-exams.component').then(
            (m) => m.ContractingMedicalExamsComponent,
          ),
      },
      {
        path: 'contracting/employees/:employeeId/documents',
        canActivate: [permissionGuard],
        data: { permissions: ['CONTRATACION_DOCUMENTOS_VER'] },
        loadComponent: () =>
          import('./features/contracting/contracting-documents.component').then(
            (m) => m.ContractingDocumentsComponent,
          ),
      },
      {
        path: 'contracting/employees/:employeeId/certificates',
        canActivate: [permissionGuard],
        data: { permissions: ['CONTRATACION_VER'] },
        loadComponent: () =>
          import('./features/contracting/contracting-certificates.component').then(
            (m) => m.ContractingCertificatesComponent,
          ),
      },
      {
        path: 'contracting/alerts',
        canActivate: [permissionGuard],
        data: { permissions: ['CONTRATACION_ALERTAS_VER'] },
        loadComponent: () =>
          import('./features/contracting/contracting-alerts.component').then(
            (m) => m.ContractingAlertsComponent,
          ),
      },
      {
        path: 'users',
        canActivate: [permissionGuard],
        data: { permissions: ['USUARIOS_LISTAR', 'USUARIOS_VER'] },
        loadComponent: () =>
          import('./features/users/users.component').then((m) => m.UsersComponent),
      },
      {
        path: 'users/create',
        canActivate: [permissionGuard],
        data: { permissions: ['USUARIOS_CREAR'] },
        loadComponent: () =>
          import('./features/users/user-create.component').then((m) => m.UserCreateComponent),
      },
      {
        path: 'users/:id',
        canActivate: [permissionGuard],
        data: { permissions: ['USUARIOS_VER'] },
        loadComponent: () =>
          import('./features/users/user-detail.component').then((m) => m.UserDetailComponent),
      },
      {
        path: 'roles',
        canActivate: [permissionGuard],
        data: { permissions: ['ROLES_LISTAR', 'ROLES_VER'] },
        loadComponent: () =>
          import('./features/catalogs/roles.component').then((m) => m.RolesComponent),
      },
      {
        path: 'domains',
        canActivate: [permissionGuard],
        data: { permissions: ['DOMINIOS_LISTAR'] },
        loadComponent: () =>
          import('./features/catalogs/domains.component').then((m) => m.DomainsComponent),
      },
      {
        path: 'permissions',
        canActivate: [permissionGuard],
        data: { permissions: ['PERMISOS_LISTAR', 'PERMISOS_VER'] },
        loadComponent: () =>
          import('./features/catalogs/permissions.component').then((m) => m.PermissionsComponent),
      },
      {
        path: 'parameters',
        canActivate: [permissionGuard],
        data: { permissions: ['PARAMETROS_VER'] },
        loadComponent: () => import('./features/parameters/parameters.component').then((m) => m.ParametersComponent),
      },
      {
        path: 'parameters/areas',
        canActivate: [permissionGuard],
        data: { permissions: ['PARAMETROS_VER'] },
        loadComponent: () => import('./features/parameters/areas.component').then((m) => m.ParametersAreasComponent),
      },
      {
        path: 'parameters/positions',
        canActivate: [permissionGuard],
        data: { permissions: ['PARAMETROS_VER'] },
        loadComponent: () => import('./features/parameters/positions.component').then((m) => m.ParametersPositionsComponent),
      },
      {
        path: 'parameters/contract-types',
        canActivate: [permissionGuard],
        data: { permissions: ['PARAMETROS_VER'] },
        loadComponent: () => import('./features/parameters/contract-types.component').then((m) => m.ParametersContractTypesComponent),
      },
      {
        path: 'parameters/document-types',
        canActivate: [permissionGuard],
        data: { permissions: ['PARAMETROS_VER'] },
        loadComponent: () => import('./features/parameters/document-types.component').then((m) => m.ParametersDocumentTypesComponent),
      },
      {
        path: 'parameters/labor-document-types',
        canActivate: [permissionGuard],
        data: { permissions: ['PARAMETROS_VER'] },
        loadComponent: () => import('./features/parameters/labor-document-types.component').then((m) => m.ParametersLaborDocumentTypesComponent),
      },
      {
        path: 'parameters/social-security-entities',
        canActivate: [permissionGuard],
        data: { permissions: ['PARAMETROS_VER'] },
        loadComponent: () => import('./features/parameters/social-security-entities.component').then((m) => m.ParametersSocialSecurityEntitiesComponent),
      },
      {
        path: 'parameters/medical-exam-types',
        canActivate: [permissionGuard],
        data: { permissions: ['PARAMETROS_VER'] },
        loadComponent: () => import('./features/parameters/medical-exam-types.component').then((m) => m.ParametersMedicalExamTypesComponent),
      },
      {
        path: 'parameters/novelty-types',
        canActivate: [permissionGuard],
        data: { permissions: ['PARAMETROS_VER'] },
        loadComponent: () => import('./features/parameters/novelty-types.component').then((m) => m.ParametersNoveltyTypesComponent),
      },
      { path: 'parameters/geography', canActivate:[permissionGuard], data:{permissions:['PARAMETROS_VER']}, loadComponent:()=>import('./features/parameters/geography.component').then(m=>m.ParametersGeographyComponent) },
      {
        path: 'parameters/uniform-items',
        canActivate: [permissionGuard],
        data: { permissions: ['PARAMETROS_VER'] },
        loadComponent: () => import('./features/parameters/uniform-items.component').then((m) => m.ParametersUniformItemsComponent),
      },
      {
        path: 'parameters/system',
        canActivate: [permissionGuard],
        data: { permissions: ['PARAMETROS_VER'] },
        loadComponent: () => import('./features/parameters/system-parameters.component').then((m) => m.ParametersSystemParametersComponent),
      },
      {
        path: 'parameters/limpieza',
        canActivate: [permissionGuard],
        data: { permissions: ['ARCHIVOS_LIMPIEZA_VER'] },
        loadComponent: () => import('./features/parameters/limpieza.component').then((m) => m.ParametersLimpiezaComponent),
      },
      {
        path: 'profile',
        loadComponent: () =>
          import('./features/profile/profile.component').then((m) => m.ProfileComponent),
      },
      {
        path: 'change-password',
        loadComponent: () =>
          import('./features/profile/change-password.component').then(
            (m) => m.ChangePasswordComponent,
          ),
      },
      {
        path: 'unauthorized',
        loadComponent: () =>
          import('./features/system/system-pages.component').then((m) => m.UnauthorizedComponent),
      },
      // Proyección semanal de producción de rosas
      {
        path: 'proyecciones',
        canActivate: [permissionGuard],
        data: { permissions: ['PROYECCIONES_VER'] },
        children: [
          { path: 'bloques', loadComponent: () => BloquesListComponent },
          { path: 'bloques/nuevo', canActivate: [permissionGuard], data: { permissions: ['PROYECCIONES_ADMINISTRAR'] }, loadComponent: () => BloqueFormComponent },
          { path: 'bloques/:id/editar', canActivate: [permissionGuard], data: { permissions: ['PROYECCIONES_ADMINISTRAR'] }, loadComponent: () => BloqueFormComponent },
          { path: 'semanas', loadComponent: () => SemanasListComponent },
          { path: 'semanas/nuevo', canActivate: [permissionGuard], data: { permissions: ['PROYECCIONES_CREAR'] }, loadComponent: () => SemanaFormComponent },
          { path: 'semanas/:id', loadComponent: () => SemanaDetalleComponent },
          { path: 'semanas/:idProyeccionSemana/bloques/:idBloque/muestras', canActivate: [permissionGuard], data: { permissions: ['PROYECCIONES_CREAR'] }, loadComponent: () => MuestraCapturaComponent },
          { path: 'semanas/:id/proyeccion', loadComponent: () => ProyeccionGraficoComponent },
          { path: 'variedades', loadComponent: () => VariedadesListComponent },
          { path: 'variedades/nuevo', canActivate: [permissionGuard], data: { permissions: ['PROYECCIONES_ADMINISTRAR'] }, loadComponent: () => VariedadFormComponent },
          { path: 'variedades/:id/editar', canActivate: [permissionGuard], data: { permissions: ['PROYECCIONES_ADMINISTRAR'] }, loadComponent: () => VariedadFormComponent },
        ],
      },

      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
    ],
  },
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  { path: '**', redirectTo: 'login' },
];
