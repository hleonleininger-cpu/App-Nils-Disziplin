// Fertige Lernpakete mit Quellen. Jede Datei in ./real ist ein Paket im Format disziplin-pack/1.
// Die Quellen stehen im Paket selbst, Aussagen ohne sichere Belegung sind als "uncertain" markiert.
import finanzenZins from './real/finanzen-zinseszins.json';
import finanzenChef from './real/finanzen-chefwissen.json';
import investierenEtf from './real/investieren-etf.json';
import programmieren from './real/programmieren-basics.json';
import gespraech from './real/gespraech-zuhoeren.json';
import mentalist from './real/mentalist-koerpersprache.json';
import sherlock from './real/sherlock-beobachten.json';
import buecher from './real/buecher-aktiv-lesen.json';
import schuleAbleitung from './real/schule-ableitung.json';
import schuleFacharbeit from './real/schule-facharbeit.json';
import selbstverteidigung from './real/selbstverteidigung-deeskalation.json';
import gentlemanAuftreten from './real/gentleman-auftreten.json';
import gentlemanManieren from './real/gentleman-manieren.json';
import rhetorik from './real/rhetorik-grundlagen.json';
import selbstorganisation from './real/selbstorganisation-grundlagen.json';
import kleidung from './real/kleidung-grundlagen.json';

export const BUILTIN_PACKS = [
  finanzenZins, finanzenChef, investierenEtf, programmieren, gespraech, mentalist, sherlock, buecher,
  schuleAbleitung, schuleFacharbeit, selbstverteidigung, gentlemanAuftreten, gentlemanManieren, rhetorik, selbstorganisation, kleidung,
].map((p) => ({ ...p, placeholder: false }));
