import { Injectable, signal } from '@angular/core';

/**
 * Canal global para avisar al usuario que la sesión expiró y para
 * cortar el envío de peticiones secundarias después del 401.
 */
@Injectable({ providedIn: 'root' })
export class SessionNotificationService {
  private readonly messageState = signal<string | null>(null);
  private readonly expiredState = signal(false);

  /** Mensaje a mostrar en el toast global; null = oculto. */
  readonly message = this.messageState.asReadonly();
  /** true después de detectar un 401 por expiración: el interceptor corta nuevas peticiones. */
  readonly expired = this.expiredState.asReadonly();

  notify(message: string): void {
    this.messageState.set(message);
    this.expiredState.set(true);
  }

  /** El usuario cerró el aviso: ocultar toast (el flag expired persiste hasta el próximo login). */
  acknowledge(): void {
    this.messageState.set(null);
  }

  /** Tras un login exitoso se rearma el interceptor. */
  reset(): void {
    this.messageState.set(null);
    this.expiredState.set(false);
  }
}
