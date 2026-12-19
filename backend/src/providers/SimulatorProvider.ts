import { NormalizedMatch, SportsDataProvider } from './types';

/**
 * Proveedor del Modo Simulador (panel Admin).
 * Los partidos y eventos del simulador se crean y disparan directamente desde
 * el panel Admin pasando por el mismo motor Fan-Out. Nunca es sobrescrito por
 * proveedores externos.
 */
export class SimulatorProvider implements SportsDataProvider {
  readonly name = 'SIMULATOR';

  isEnabled(): boolean {
    return true;
  }

  async fetchAgenda(_leagueIds: string[]): Promise<NormalizedMatch[]> {
    return [];
  }

  async fetchLiveUpdates(_leagueIds: string[]): Promise<NormalizedMatch[]> {
    return [];
  }
}
