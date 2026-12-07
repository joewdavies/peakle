// Peakle's own words; everything shared is in the kit. Keys are English.
import type { Translations } from '@joewdavies/minigame-kit';

type Row = [en: string, es: string, fr: string, de: string];

const rows: Row[] = [
  [
    "Find today's highest point!",
    '¡Encuentra el punto más alto de hoy!',
    'Trouvez le point culminant du jour !',
    'Finde den höchsten Punkt des Tages!',
  ],
  [
    'Find the highest point: {country}',
    'Busca el punto más alto: {country}',
    'Trouvez le point culminant : {country}',
    'Höchster Punkt gesucht: {country}',
  ],
  [
    "Tap the highest point of today's country. You have 6 taps.",
    'Toca el punto más alto del país de hoy. Tienes 6 toques.',
    'Touchez le point culminant du pays du jour. Vous avez 6 essais.',
    'Tippe auf den höchsten Punkt des heutigen Landes. Du hast 6 Versuche.',
  ],
  [
    'Each miss shows the distance and direction from your tap to the summit, and how close you were.',
    'Cada fallo muestra la distancia y la dirección desde tu toque hasta la cima, y lo cerca que estabas.',
    'Chaque raté indique la distance et la direction jusqu’au sommet, et votre proximité.',
    'Jeder Fehlversuch zeigt Entfernung und Richtung zum Gipfel und wie nah du warst.',
  ],
  [
    'Misses reveal clues: main rivers after 2, relief shading after 4 and the mountain range after 5.',
    'Los fallos dan pistas: los ríos principales tras 2, el relieve tras 4 y la cordillera tras 5.',
    'Les ratés donnent des indices : les grands fleuves après 2, le relief après 4 et la chaîne de montagnes après 5.',
    'Fehlversuche geben Hinweise: große Flüsse nach 2, Relief nach 4 und das Gebirge nach 5.',
  ],
  [
    'A tap near enough wins: within 15 km, or more in large countries.',
    'Basta con acercarse: a menos de 15 km, o más en los países grandes.',
    'Il suffit d’être assez près : à moins de 15 km, davantage dans les grands pays.',
    'Nah genug reicht: bis 15 km, in großen Ländern auch mehr.',
  ],
  [
    'By keyboard: select the map, move the crosshair with the arrow keys and press Enter. Plus and minus zoom.',
    'Con teclado: selecciona el mapa, mueve la mira con las flechas y pulsa Intro. Más y menos amplían.',
    'Au clavier : sélectionnez la carte, déplacez le viseur avec les flèches et appuyez sur Entrée. Plus et moins zooment.',
    'Mit der Tastatur: Karte auswählen, das Fadenkreuz mit den Pfeiltasten bewegen und Enter drücken. Plus und Minus zoomen.',
  ],
  [
    'Tap inside the country.',
    'Toca dentro del país.',
    'Touchez à l’intérieur du pays.',
    'Tippe innerhalb des Landes.',
  ],
  ['Map of', 'Mapa de', 'Carte :', 'Karte von'],
  [
    'Use the arrow keys to move the crosshair and Enter to place it.',
    'Mueve la mira con las flechas y colócala con Intro.',
    'Déplacez le viseur avec les flèches et validez avec Entrée.',
    'Bewege das Fadenkreuz mit den Pfeiltasten und setze es mit Enter.',
  ],
  [
    'Map showing the highest point and your taps:',
    'Mapa con el punto más alto y tus toques:',
    'Carte du point culminant et de vos essais :',
    'Karte mit dem höchsten Punkt und deinen Versuchen:',
  ],
  ['centre', 'centro', 'centre', 'Mitte'],
  [
    'outside the country',
    'fuera del país',
    'hors du pays',
    'außerhalb des Landes',
  ],
  ['Zoom in', 'Acercar', 'Zoom avant', 'Vergrößern'],
  ['Zoom out', 'Alejar', 'Zoom arrière', 'Verkleinern'],
  [
    'Reset view',
    'Restablecer vista',
    'Réinitialiser la vue',
    'Ansicht zurücksetzen',
  ],
  [
    'New clue: the main rivers are on the map.',
    'Nueva pista: los ríos principales están en el mapa.',
    'Nouvel indice : les grands fleuves sont sur la carte.',
    'Neuer Hinweis: Die großen Flüsse sind auf der Karte.',
  ],
  [
    'New clue: no major rivers here.',
    'Nueva pista: aquí no hay grandes ríos.',
    'Nouvel indice : pas de grand fleuve ici.',
    'Neuer Hinweis: Hier gibt es keine großen Flüsse.',
  ],
  [
    'New clue: relief shading is on the map.',
    'Nueva pista: el relieve está en el mapa.',
    'Nouvel indice : le relief est sur la carte.',
    'Neuer Hinweis: Das Relief ist auf der Karte.',
  ],
  ['Rivers', 'Ríos', 'Fleuves', 'Flüsse'],
  [
    'no major rivers here',
    'no hay grandes ríos',
    'pas de grand fleuve',
    'keine großen Flüsse',
  ],
  ['Mountain range', 'Cordillera', 'Chaîne de montagnes', 'Gebirge'],
  ['none named', 'sin nombre propio', 'aucune', 'keines'],
  ['Highest point', 'Punto más alto', 'Point culminant', 'Höchster Punkt'],
  ['Height', 'Altitud', 'Altitude', 'Höhe'],
  ['Fact', 'Dato', 'Le saviez-vous', 'Wissenswertes'],
  [
    'This high point is a volcano.',
    'Este punto culminante es un volcán.',
    'Ce point culminant est un volcan.',
    'Dieser höchste Punkt ist ein Vulkan.',
  ],
  [
    'By height it is number {rank} of {of} national high points.',
    'Por altitud es el número {rank} de {of} techos nacionales.',
    'Par l’altitude, c’est le numéro {rank} sur {of} points culminants nationaux.',
    'Nach Höhe ist er Nummer {rank} von {of} höchsten Punkten der Staaten.',
  ],
  [
    'It is also the highest point of {countries}.',
    'También es el punto más alto de {countries}.',
    'C’est aussi le point culminant de : {countries}.',
    'Er ist auch der höchste Punkt von {countries}.',
  ],
  [
    'Borders and rivers:',
    'Fronteras y ríos:',
    'Frontières et fleuves :',
    'Grenzen und Flüsse:',
  ],
  [
    'Summits, heights and ranges:',
    'Cimas, altitudes y cordilleras:',
    'Sommets, altitudes et chaînes :',
    'Gipfel, Höhen und Gebirge:',
  ],
  ['Relief:', 'Relieve:', 'Relief :', 'Relief:'],
  ['sources', 'fuentes', 'sources', 'Quellen'],
  [
    'Borders shown do not imply any position on disputed territories. Where a summit, its height or its owner is disputed, the game follows one common source and takes no side.',
    'Las fronteras mostradas no implican ninguna posición sobre territorios en disputa. Cuando se discute una cima, su altitud o su pertenencia, el juego sigue una fuente habitual sin tomar partido.',
    'Les frontières affichées n’impliquent aucune position sur les territoires disputés. Quand un sommet, son altitude ou son appartenance est contesté, le jeu suit une source courante sans prendre parti.',
    'Die dargestellten Grenzen sind keine Stellungnahme zu umstrittenen Gebieten. Wo Gipfel, Höhe oder Zugehörigkeit strittig sind, folgt das Spiel einer gängigen Quelle und ergreift keine Partei.',
  ],
  [
    'No accounts, ads or tracking. Your results stay in this browser.',
    'Sin cuentas, anuncios ni seguimiento. Tus resultados se quedan en este navegador.',
    'Sans compte, publicité ni pistage. Vos résultats restent dans ce navigateur.',
    'Keine Konten, Werbung oder Tracking. Deine Ergebnisse bleiben in diesem Browser.',
  ],
  [
    'More maps by Joe Davies:',
    'Más mapas de Joe Davies:',
    'D’autres cartes de Joe Davies :',
    'Mehr Karten von Joe Davies:',
  ],
  [
    'The map data could not be loaded.',
    'No se pudieron cargar los datos del mapa.',
    'Impossible de charger les données de la carte.',
    'Die Kartendaten konnten nicht geladen werden.',
  ],
  ['Try again', 'Reintentar', 'Réessayer', 'Erneut versuchen'],
  ['Loading…', 'Cargando…', 'Chargement…', 'Lädt…'],
];

export const translations: Translations = {
  en: Object.fromEntries(rows.map(([en]) => [en, en])),
  es: Object.fromEntries(rows.map(([en, es]) => [en, es])),
  fr: Object.fromEntries(rows.map(([en, , fr]) => [en, fr])),
  de: Object.fromEntries(rows.map(([en, , , de]) => [en, de])),
};
