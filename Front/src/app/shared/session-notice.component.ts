import { Component, inject } from '@angular/core';
import { SessionNotificationService } from '../core/services/session-notification.service';

@Component({
  selector: 'app-session-notice',
  standalone: true,
  template: `
    @if (notification.message(); as message) {
      <div class="session-toast" role="alert" aria-live="assertive">
        <span class="session-toast-icon" aria-hidden="true">!</span>
        <div class="session-toast-body">
          <strong>Sesión finalizada</strong>
          <p>{{ message }}</p>
        </div>
        <button type="button" class="session-toast-close" (click)="notification.acknowledge()" aria-label="Cerrar aviso">×</button>
      </div>
    }
  `,
  styles: [`
    .session-toast { position: fixed; top: 1rem; right: 1rem; z-index: 3000; display: flex; align-items: center; gap: .75rem; max-width: 380px; padding: .85rem 1rem; background: #a12828; color: #fff; border-radius: 12px; box-shadow: 0 18px 45px rgba(7, 35, 29, .35); animation: toast-in .25s ease-out; }
    .session-toast-icon { display: grid; place-items: center; width: 2rem; height: 2rem; flex: 0 0 2rem; border-radius: 50%; background: rgba(255, 255, 255, .18); font-size: 1.1rem; font-weight: 800; }
    .session-toast-body p { margin: .15rem 0 0; font-size: .85rem; line-height: 1.35; opacity: .95; }
    .session-toast-body strong { font-size: .8rem; text-transform: uppercase; letter-spacing: .04em; opacity: .85; }
    .session-toast-close { border: 0; background: transparent; color: #fff; font-size: 1.4rem; line-height: 1; cursor: pointer; padding: .25rem .4rem; opacity: .85; }
    .session-toast-close:hover { opacity: 1; }
    @keyframes toast-in { from { opacity: 0; transform: translateY(-.5rem); } to { opacity: 1; transform: translateY(0); } }
  `],
})
export class SessionNoticeComponent {
  protected readonly notification = inject(SessionNotificationService);
}
