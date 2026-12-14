import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AlertModalBridgeComponent } from './shared/alert-modal-bridge.component';
import { SessionNoticeComponent } from './shared/session-notice.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, AlertModalBridgeComponent, SessionNoticeComponent],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
}
