import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ConnectivityStatusService } from '../core/services/connectivity-status.service';
import { ConnectivityStatusComponent } from './connectivity-status.component';

describe('ConnectivityStatusComponent', () => {
  it('collapses without changing sync state, then re-expands on completion', () => {
    TestBed.configureTestingModule({ imports: [ConnectivityStatusComponent] });
    const fixture = TestBed.createComponent(ConnectivityStatusComponent);
    const connectivity = TestBed.inject(ConnectivityStatusService);
    connectivity.setOnline(true);
    connectivity.setSyncState({
      kind: 'syncing',
      pending: 2,
      conflicts: 0,
      synced: 0,
      total: 2,
      message: null,
    });
    fixture.detectChanges();

    const unloadEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unloadEvent);
    expect(unloadEvent.defaultPrevented).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Sincronizando');
    fixture.nativeElement.querySelector('.connectivity-pill-close').click();
    fixture.detectChanges();

    expect(connectivity.syncState().kind).toBe('syncing');
    expect(fixture.nativeElement.querySelector('.connectivity-dot-count').textContent.trim()).toBe('2');
    expect(fixture.nativeElement.querySelector('.connectivity-pill')).toBeNull();

    connectivity.setSyncState({
      kind: 'completed',
      pending: 0,
      conflicts: 0,
      synced: 2,
      total: 2,
      message: null,
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.connectivity-pill')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Sincronización completada');
  });

  it('shows offline status and lets the user collapse it to a dot', () => {
    TestBed.configureTestingModule({ imports: [ConnectivityStatusComponent] });
    const fixture = TestBed.createComponent(ConnectivityStatusComponent);
    const connectivity = TestBed.inject(ConnectivityStatusService);
    connectivity.setOnline(false);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Sin conexión');
    fixture.nativeElement.querySelector('.connectivity-pill-close').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.connectivity-dot')).not.toBeNull();
  });
});
