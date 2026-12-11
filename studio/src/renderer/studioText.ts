import { localized, type ThemeChoice } from '@splatia/core';

/** Texts of the studio's screens, in every language. */
export interface StudioText {
  projectsTab: string;
  settingsTab: string;
  backToProjects: string;
  // Projects
  projectsTitle: string;
  openFile: string;
  readingFile: string;
  refresh: string;
  loading: string;
  noProjectOnServer: string;
  modelReady: string;
  noModelYet: string;
  downloading: string;
  open3dView: string;
  // 3D view
  helpUnlocked: string;
  helpLocked: string;
  loadingSplats(title: string, count: string): string;
  splats(title: string, count: string): string;
  pointCloud(title: string, count: string): string;
  cannotDisplay(title: string, reason: string): string;
  // Settings
  serverSettings: string;
  serverAddress: string;
  accessToken: string;
  testConnection: string;
  save: string;
  appearance: string;
  themeChoice: Record<ThemeChoice, string>;
}

const en: StudioText = {
  projectsTab: 'Projects',
  settingsTab: 'Settings',
  backToProjects: '‹ Projects',
  projectsTitle: 'Projects',
  openFile: 'Open a file…',
  readingFile: 'Reading the file…',
  refresh: 'Refresh',
  loading: 'Loading…',
  noProjectOnServer: 'No project on the server yet.',
  modelReady: '3D model ready',
  noModelYet: 'no 3D model yet',
  downloading: 'Downloading…',
  open3dView: 'Open 3D view',
  helpUnlocked: 'Click in the view to look around · Esc to get the mouse back',
  helpLocked:
    'Move: W A S D (Z Q S D on AZERTY) or arrows · Up: Space · Down: C · Faster: Shift · Esc to stop',
  loadingSplats: (title, count) => `${title} · loading ${count} splats…`,
  splats: (title, count) => `${title} · ${count} splats`,
  pointCloud: (title, count) => `${title} · ${count} points · point cloud, not a trained model`,
  cannotDisplay: (title, reason) => `${title} · could not display the model: ${reason}`,
  serverSettings: 'Server settings',
  serverAddress: 'Server address',
  accessToken: 'Access token',
  testConnection: 'Test connection',
  save: 'Save',
  appearance: 'Appearance',
  themeChoice: { system: 'Automatic', light: 'Light', dark: 'Dark' },
};

/** French typography: a no-break space before ":". */
const NBSP = ' ';

const fr: StudioText = {
  projectsTab: 'Projets',
  settingsTab: 'Réglages',
  backToProjects: '‹ Projets',
  projectsTitle: 'Projets',
  openFile: 'Ouvrir un fichier…',
  readingFile: 'Lecture du fichier…',
  refresh: 'Actualiser',
  loading: 'Chargement…',
  noProjectOnServer: 'Aucun projet sur le serveur pour l’instant.',
  modelReady: 'modèle 3D prêt',
  noModelYet: 'pas encore de modèle 3D',
  downloading: 'Téléchargement…',
  open3dView: 'Ouvrir la vue 3D',
  helpUnlocked: 'Cliquez dans la vue pour regarder autour · Échap pour récupérer la souris',
  helpLocked: `Se déplacer${NBSP}: Z Q S D (W A S D en QWERTY) ou flèches · Monter${NBSP}: Espace · Descendre${NBSP}: C · Plus vite${NBSP}: Maj · Échap pour arrêter`,
  loadingSplats: (title, count) => `${title} · chargement de ${count} splats…`,
  splats: (title, count) => `${title} · ${count} splats`,
  pointCloud: (title, count) =>
    `${title} · ${count} points · nuage de points, pas un modèle entraîné`,
  cannotDisplay: (title, reason) => `${title} · impossible d’afficher le modèle${NBSP}: ${reason}`,
  serverSettings: 'Réglages du serveur',
  serverAddress: 'Adresse du serveur',
  accessToken: 'Jeton d’accès',
  testConnection: 'Tester la connexion',
  save: 'Enregistrer',
  appearance: 'Apparence',
  themeChoice: { system: 'Automatique', light: 'Clair', dark: 'Sombre' },
};

/** The studio's texts in the language chosen at start-up. */
export const studioText = localized<StudioText>({ en, fr });
