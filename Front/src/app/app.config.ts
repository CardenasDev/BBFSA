import { APP_INITIALIZER, ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideServiceWorker } from '@angular/service-worker';

import { environment } from '../environments/environment';
import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { OfflineEvaluationService } from './core/services/offline-evaluation.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor])),
    {
      provide: APP_INITIALIZER,
      multi: true,
      deps: [OfflineEvaluationService],
      useFactory: (offlineEvaluations: OfflineEvaluationService) => () => offlineEvaluations.items,
    },
    provideServiceWorker('ngsw-worker.js', { enabled: environment.serviceWorkerEnabled })
  ]
};
