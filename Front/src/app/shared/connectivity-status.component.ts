import { Component, inject } from '@angular/core';
import { ConnectivityStatusService } from '../core/services/connectivity-status.service';

/**
 * Pill global de conectividad/sincronización. Es ajena a Novedades y a
 * Notificaciones: nunca navega ni abre módulos; la X solo la colapsa a un
 * punto con contador y la sincronización continúa.
 */
@Component({
  selector: 'app-connectivity-status',
  standalone: true,
  template: `
    @if (connectivity.visible()) {
      @if (connectivity.collapsed()) {
        <button
          type="button"
          class="connectivity-dot"
          (click)="connectivity.expand()"
          [attr.aria-label]="'Mostrar estado de sincronización: ' + connectivity.message()"
          title="Mostrar estado de sincronización"
        >
          <span class="connectivity-dot-core" aria-hidden="true"></span>
          @if (connectivity.pendingTotal() > 0) {
            <span class="connectivity-dot-count">{{ connectivity.pendingTotal() }}</span>
          }
        </button>
      } @else {
        <div
          class="connectivity-pill"
          role="status"
          aria-live="polite"
          [class.offline]="!connectivity.online()"
          [class.paused]="connectivity.syncState().kind === 'paused'"
          [class.conflict]="connectivity.syncState().kind === 'conflict'"
        >
          <span class="connectivity-pill-text">{{ connectivity.message() }}</span>
          <button
            type="button"
            class="connectivity-pill-close"
            (click)="connectivity.collapse()"
            aria-label="Colapsar aviso de sincronización"
          >
            ×
          </button>
        </div>
      }
    }
  `,
  styles: [
    `
      .connectivity-pill {
        position: fixed;
        right: 1rem;
        bottom: 1rem;
        z-index: 2500;
        display: flex;
        align-items: center;
        gap: 0.6rem;
        max-width: min(92vw, 400px);
        padding: 0.7rem 0.9rem;
        background: #1b3a2d;
        color: #fff;
        border-radius: 999px;
        box-shadow: 0 14px 35px rgba(7, 35, 29, 0.35);
        font-size: 0.85rem;
        font-weight: 700;
      }
      .connectivity-pill.offline {
        background: #6b4e12;
      }
      .connectivity-pill.paused,
      .connectivity-pill.conflict {
        background: #7a3b12;
      }
      .connectivity-pill-text {
        line-height: 1.3;
      }
      .connectivity-pill-close {
        border: 0;
        background: transparent;
        color: #fff;
        font-size: 1.15rem;
        line-height: 1;
        cursor: pointer;
        padding: 0.15rem 0.35rem;
        opacity: 0.85;
        flex: 0 0 auto;
      }
      .connectivity-pill-close:hover {
        opacity: 1;
      }
      .connectivity-dot {
        position: fixed;
        right: 1rem;
        bottom: 1rem;
        z-index: 2500;
        display: grid;
        place-items: center;
        width: 2.75rem;
        height: 2.75rem;
        border: 0;
        border-radius: 50%;
        background: #1b3a2d;
        box-shadow: 0 12px 30px rgba(7, 35, 29, 0.35);
        cursor: pointer;
      }
      .connectivity-dot-core {
        width: 0.8rem;
        height: 0.8rem;
        border-radius: 50%;
        background: #f2c14e;
      }
      .connectivity-dot-count {
        position: absolute;
        top: -0.3rem;
        right: -0.3rem;
        min-width: 1.25rem;
        height: 1.25rem;
        padding: 0 0.3rem;
        border-radius: 999px;
        background: #a12828;
        color: #fff;
        font-size: 0.7rem;
        font-weight: 800;
        display: grid;
        place-items: center;
      }
    `,
  ],
})
export class ConnectivityStatusComponent {
  protected readonly connectivity = inject(ConnectivityStatusService);
}
