import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NoveltyPanel, NoveltyPanelEmpleado } from '../../core/models/novelty.models';

@Component({
  selector: 'app-novelty-dashboard-card',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './novelty-dashboard-card.component.html',
  styleUrl: './novelty-dashboard-card.component.scss',
})
export class NoveltyDashboardCardComponent {
  @Input() panel: NoveltyPanel | null = null;

  periodo(row: NoveltyPanelEmpleado): string {
    return row.fecha_fin ? `${row.fecha_inicio} a ${row.fecha_fin}` : row.fecha_inicio;
  }
}
