import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AlertModalBridgeComponent } from './shared/alert-modal-bridge.component';
import { SessionNoticeComponent } from './shared/session-notice.component';
import { ConnectivityStatusComponent } from './shared/connectivity-status.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, AlertModalBridgeComponent, SessionNoticeComponent, ConnectivityStatusComponent],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
}
