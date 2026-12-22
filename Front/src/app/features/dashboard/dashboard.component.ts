import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { HealthService } from '../../core/services/catalog.service';
import { NotificationService } from '../../core/services/notification.service';
import { KpiService } from '../../core/services/kpi.service';
import { EvaluationService } from '../../core/services/evaluation.service';
import { EvaluationDashboardCardComponent } from './evaluation-dashboard-card.component';
import { NoveltyDashboardCardComponent } from './novelty-dashboard-card.component';
import { NoveltyService } from '../../core/services/novelty.service';
import { NoveltyPanel } from '../../core/models/novelty.models';
import { NotificationSummary } from '../../core/models/notification.models';
import { DashboardLatestEvaluation } from '../../core/models/evaluation.models';

@Component({ standalone: true, imports: [RouterLink, EvaluationDashboardCardComponent, NoveltyDashboardCardComponent], template: `
  <div class="page-heading"><div><p class="eyebrow">Resumen general</p><h1>Hola, {{ auth.currentUser()?.nombre_usuario }}</h1><p class="muted">Este es el estado actual de tu acceso administrativo.</p></div><span class="badge" [class.success]="backendOnline()">API {{ backendOnline() ? 'conectada' : healthDone() ? 'sin conexión' : 'verificando' }}</span></div>
  @if (auth.hasPermission('EMPLEADOS_KPI_VER') && kpiData()) {
    <section class="panel">
      <div class="panel-heading"><div><h2>KPI Rotación (3m)</h2><p class="muted">Tasa de rotación de personal activo últimos 3 meses.</p></div></div>
      <a class="kpi-card-link" routerLink="/admin/employees/kpi">
        <article class="stat-card kpi-card">
          <span class="kpi-label">Tasa de Rotación</span>
          <strong class="kpi-value">{{ kpiData()!.tasa_rotacion_3m.toFixed(2) }}%</strong>
          <small>Clic para ver detalle</small>
        </article>
      </a>
    </section>
  }
  @if (auth.hasPermission('DASHBOARD_EVALUACION_ULTIMA_VER')) {
    <app-evaluation-dashboard-card [evaluation]="latestEvaluation()" />
  }
  @if (auth.hasPermission('DASHBOARD_NOVEDADES_VER')) {
    <app-novelty-dashboard-card [panel]="noveltyPanel()" />
  }
  @if (auth.hasPermission('NOTIFICACIONES_VER')) {
    <section class="panel"><div class="panel-heading"><div><h2>Alertas laborales</h2><p class="muted">Información prioritaria según tus permisos.</p></div></div>
      <div class="stats-grid">
        <article class="stat-card"><span>No leídas</span><strong>{{ notificationSummary()?.total_no_leidas ?? 0 }}</strong><small>Requieren revisión</small></article>
        <article class="stat-card"><span>Críticas</span><strong>{{ notificationSummary()?.total_criticas ?? 0 }}</strong><small>Atención prioritaria</small></article>
        <article class="stat-card"><span>Capacitación y novedades</span><strong>{{ (notificationSummary()?.total_capacitaciones ?? 0) + (notificationSummary()?.total_novedades ?? 0) }}</strong><small>Seguimientos activos</small></article>
      </div>
      <div class="card-actions"><a class="btn primary small" routerLink="/admin/notifications">Ver todas</a></div>
    </section>
  }
`, })
export class DashboardComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly health = inject(HealthService);
  private readonly notifications = inject(NotificationService);
  private readonly kpi = inject(KpiService);
  private readonly evaluations = inject(EvaluationService);
  private readonly noveltyService = inject(NoveltyService);
  readonly backendOnline = signal(false);
  readonly healthDone = signal(false);
  readonly notificationSummary = signal<NotificationSummary | null>(null);
  readonly kpiData = signal<{ tasa_rotacion_3m: number } | null>(null);
  readonly latestEvaluation = signal<DashboardLatestEvaluation | null>(null);
  readonly noveltyPanel = signal<NoveltyPanel | null>(null);
  ngOnInit(): void {
    this.auth.me().subscribe({ next: () => this.loadNotificationSummary(), error: () => undefined });
    this.loadNotificationSummary();
    this.loadKpi();
    this.loadLatestEvaluation();
    this.loadNoveltyPanel();
    this.health.check().subscribe({ next: (data) => { this.backendOnline.set(data.status === 'ok'); this.healthDone.set(true); }, error: () => this.healthDone.set(true) });
  }
  private loadNotificationSummary(): void { if (this.auth.hasPermission('NOTIFICACIONES_VER')) this.notifications.summary().subscribe({ next: (summary) => this.notificationSummary.set(summary), error: () => undefined }); }
  private loadKpi(): void { if (this.auth.hasPermission('EMPLEADOS_KPI_VER')) this.kpi.getRotationAndDemographics().subscribe({ next: (data) => this.kpiData.set({ tasa_rotacion_3m: data.tasa_rotacion_3m }), error: () => undefined }); }
  private loadLatestEvaluation(): void { if (this.auth.hasPermission('DASHBOARD_EVALUACION_ULTIMA_VER')) this.evaluations.getDashboardLatest().subscribe({ next: (data) => this.latestEvaluation.set(data), error: () => undefined }); }
  private loadNoveltyPanel(): void { if (this.auth.hasPermission('DASHBOARD_NOVEDADES_VER')) this.noveltyService.managementPanel().subscribe({ next: (panel) => this.noveltyPanel.set(panel), error: () => this.noveltyPanel.set(null) }); }
}
