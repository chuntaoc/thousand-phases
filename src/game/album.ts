// Microstructure album entries (GDD §13.3, first build: three systems).
import { FEC, PBSN, CUAG, MGPB } from '../engine/systems';
import { Material, eqOf } from '../engine/micro';

export interface AlbumEntry {
  id: string;
}

export const ALBUM: AlbumEntry[] = [
  { id: 'fe-ferrite' },
  { id: 'fe-hypo-low' },
  { id: 'fe-hypo-mid' },
  { id: 'fe-eutectoid' },
  { id: 'fe-eutectoid-fine' },
  { id: 'fe-hyper' },
  { id: 'fe-austenite' },
  { id: 'fe-white' },
  { id: 'fe-grey' },
  { id: 'fe-martensite' },
  { id: 'fe-bainite' },
  { id: 'cu-pure' },
  { id: 'cuni-homog' },
  { id: 'cuni-cored-light' },
  { id: 'cuni-cored' },
  { id: 'cuni-annealed' },
  { id: 'pb-pure' },
  { id: 'pb-alpha' },
  { id: 'pb-precip' },
  { id: 'pb-hypo' },
  { id: 'pb-eutectic' },
  { id: 'pb-hyper' },
  { id: 'cuzn-alpha' },
  { id: 'cuzn-duplex' },
  { id: 'cuzn-beta' },
  { id: 'cuzn-gamma' },
  { id: 'cuag-alpha' },
  { id: 'cuag-hypo' },
  { id: 'cuag-eutectic' },
  { id: 'cuag-sterling' },
  { id: 'mgpb-compound' },
  { id: 'mgpb-eutectic' },
  { id: 'mgpb-alpha' },
  { id: 'liquid-quench' },
];

export function albumKey(m: Material): string | null {
  const eq = eqOf(m);
  if (eq.phases.some((p) => p.name === 'L')) return 'liquid-quench';
  if (!m.sys) return m.base === 'Fe' ? (m.T >= 912 ? 'fe-austenite' : 'fe-ferrite') : m.base === 'Cu' ? 'cu-pure' : 'pb-pure';
  const C = m.C;
  if (m.sys === 'FeC') {
    if (m.martensite) return 'fe-martensite';
    if (m.bainite) return 'fe-bainite';
    if (eq.phases.some((p) => p.name === 'γ')) return 'fe-austenite';
    if (C > FEC.CGMAX) return m.graphite ? 'fe-grey' : 'fe-white';
    if (C < 0.022) return 'fe-ferrite';
    if (C < 0.25) return 'fe-hypo-low';
    if (C < 0.73) return 'fe-hypo-mid';
    if (C <= 0.79) return m.finePearlite ? 'fe-eutectoid-fine' : 'fe-eutectoid';
    return 'fe-hyper';
  }
  if (m.sys === 'CuNi') {
    if (m.minH < 0.6 && m.H >= 0.95) return 'cuni-annealed';
    if (m.H < 0.6) return 'cuni-cored';
    if (m.H < 0.9) return 'cuni-cored-light';
    return 'cuni-homog';
  }
  if (m.sys === 'CuZn') {
    if (C <= 39 && eq.phases.length === 1) return 'cuzn-alpha';
    const f = eq.field;
    if (f.includes('α')) return 'cuzn-duplex';
    if (f === 'β') return 'cuzn-beta';
    return 'cuzn-gamma';
  }
  if (m.sys === 'CuAg') {
    if (C <= CUAG.CA) return 'cuag-alpha';
    if (C >= CUAG.CB) return 'cuag-sterling';
    if (m.T < CUAG.TE && Math.abs(C - CUAG.CE) < 1) return 'cuag-eutectic';
    return 'cuag-hypo';
  }
  if (m.sys === 'MgPb') {
    if (Math.abs(C - MGPB.CC) <= 0.6) return 'mgpb-compound';
    if (C >= MGPB.CA) return 'mgpb-alpha';
    return 'mgpb-eutectic';
  }
  // Pb–Sn
  if (C <= PBSN.CA) return eq.phases.length === 2 ? 'pb-precip' : 'pb-alpha';
  if (C >= PBSN.CB) return 'pb-hyper';
  if (m.T >= PBSN.TE) return C < PBSN.CE ? 'pb-alpha' : 'pb-hyper';
  if (Math.abs(C - PBSN.CE) < 0.6) return 'pb-eutectic';
  return C < PBSN.CE ? 'pb-hypo' : 'pb-hyper';
}
