import { countLabel, localized, type PhotoSyncStatus, type ThemeChoice } from '@splatia/core';

/** Texts of the phone app's screens, in every language. */
export interface MobileText {
  projectsTab: string;
  settingsTab: string;
  opening: string;
  couldNotOpenDatabase: string;
  cancel: string;
  delete: string;
  longPressToDelete: string;
  loading: string;
  // Projects
  projectsTitle: string;
  newProjectName: string;
  create: string;
  noProjectYet: string;
  waitingToSend(count: number): string;
  onlyOnThisPhone: string;
  allSent: string;
  deleteProjectTitle(name: string): string;
  deleteProjectBody(onServer: boolean): string;
  // One project
  backToProjects: string;
  addPhotos: string;
  preparingPhotos: string;
  addingPhotos(done: number, total: number): string;
  photosHelp: string;
  photoCount(count: number, withGps: number): string;
  photoStatus: Record<PhotoSyncStatus, string>;
  deletePhotoTitle(fileName: string): string;
  deletePhotoBody(onServer: boolean): string;
  sendPhotos(count: number): string;
  everythingSent: string;
  checkServer: string;
  modelTitle: string;
  qualityHelp: string;
  quickPreview: string;
  bestQuality: string;
  refreshStatus: string;
  generation(quality: string, status: string, percent: number): string;
  // Settings
  serverSettings: string;
  serverAddress: string;
  accessToken: string;
  testConnection: string;
  save: string;
  appearance: string;
  themeChoice: Record<ThemeChoice, string>;
  photosTitle: string;
  notSentPhotos: string;
}

const en: MobileText = {
  projectsTab: 'Projects',
  settingsTab: 'Settings',
  opening: 'Opening…',
  couldNotOpenDatabase: 'Could not open the database',
  cancel: 'Cancel',
  delete: 'Delete',
  longPressToDelete: 'Long press to delete',
  loading: 'Loading…',
  projectsTitle: 'Projects',
  newProjectName: 'New project name',
  create: 'Create',
  noProjectYet: 'No project yet. Pull down to get the server’s projects.',
  waitingToSend: (n) => `${n} to send`,
  onlyOnThisPhone: 'only on this phone',
  allSent: 'all sent',
  deleteProjectTitle: (name) => `Delete "${name}"?`,
  deleteProjectBody: (onServer) =>
    `Its photos will be deleted ${onServer ? 'from this phone and the server' : 'from this phone'}. This cannot be undone.`,
  backToProjects: '‹ Projects',
  addPhotos: 'Add photos',
  preparingPhotos: 'Preparing the photos…',
  addingPhotos: (done, total) => `Adding photos… ${done} / ${total}`,
  photosHelp:
    'Photos are kept on the phone until they are sent: no network needed here. Long press a photo to delete it.',
  photoCount: (n, gps) => `${countLabel('en', n, 'photo', 'photos')} · ${gps} with GPS (optional)`,
  photoStatus: { pending: 'waiting to be sent', uploaded: 'on the server', failed: 'not sent' },
  deletePhotoTitle: (fileName) => `Delete ${fileName}?`,
  deletePhotoBody: (onServer) =>
    `The photo will be removed ${onServer ? 'from this phone and the server' : 'from this phone'}.`,
  sendPhotos: (n) => `Send ${countLabel('en', n, 'photo', 'photos')}`,
  everythingSent: 'Everything is sent',
  checkServer: 'Check the server',
  modelTitle: '3D model',
  qualityHelp:
    'Quick preview: a few minutes, to check the photos are enough. Best quality: several times longer, for the final model.',
  quickPreview: 'Quick preview',
  bestQuality: 'Best quality',
  refreshStatus: 'Refresh status',
  generation: (quality, status, percent) => `Generation (${quality}): ${status} (${percent}%)`,
  serverSettings: 'Server settings',
  serverAddress: 'Server address',
  accessToken: 'Access token',
  testConnection: 'Test connection',
  save: 'Save',
  appearance: 'Appearance',
  themeChoice: { system: 'Automatic', light: 'Light', dark: 'Dark' },
  photosTitle: 'Photos',
  notSentPhotos: 'Not sent',
};

/** French typography: a no-break space before ":", "?", "%", and inside « ». */
const NBSP = ' ';

const fr: MobileText = {
  projectsTab: 'Projets',
  settingsTab: 'Réglages',
  opening: 'Ouverture…',
  couldNotOpenDatabase: 'Impossible d’ouvrir la base de données',
  cancel: 'Annuler',
  delete: 'Supprimer',
  longPressToDelete: 'Appui long pour supprimer',
  loading: 'Chargement…',
  projectsTitle: 'Projets',
  newProjectName: 'Nom du nouveau projet',
  create: 'Créer',
  noProjectYet:
    'Aucun projet pour l’instant. Tirez vers le bas pour récupérer les projets du serveur.',
  waitingToSend: (n) => `${n} à envoyer`,
  onlyOnThisPhone: 'seulement sur ce téléphone',
  allSent: 'tout est envoyé',
  deleteProjectTitle: (name) => `Supprimer «${NBSP}${name}${NBSP}»${NBSP}?`,
  deleteProjectBody: (onServer) =>
    `Ses photos seront supprimées ${onServer ? 'de ce téléphone et du serveur' : 'de ce téléphone'}. Cette action est définitive.`,
  backToProjects: '‹ Projets',
  addPhotos: 'Ajouter des photos',
  preparingPhotos: 'Préparation des photos…',
  addingPhotos: (done, total) => `Ajout des photos… ${done} / ${total}`,
  photosHelp: `Les photos restent sur le téléphone jusqu’à leur envoi${NBSP}: pas besoin de réseau ici. Appui long sur une photo pour la supprimer.`,
  photoCount: (n, gps) =>
    `${countLabel('fr', n, 'photo', 'photos')} · ${gps} avec GPS (facultatif)`,
  photoStatus: { pending: 'en attente d’envoi', uploaded: 'sur le serveur', failed: 'non envoyée' },
  deletePhotoTitle: (fileName) => `Supprimer ${fileName}${NBSP}?`,
  deletePhotoBody: (onServer) =>
    `La photo sera supprimée ${onServer ? 'de ce téléphone et du serveur' : 'de ce téléphone'}.`,
  sendPhotos: (n) => `Envoyer ${countLabel('fr', n, 'photo', 'photos')}`,
  everythingSent: 'Tout est envoyé',
  checkServer: 'Vérifier le serveur',
  modelTitle: 'Modèle 3D',
  qualityHelp: `Aperçu rapide${NBSP}: quelques minutes, pour vérifier que les photos suffisent. Meilleure qualité${NBSP}: plusieurs fois plus long, pour le modèle final.`,
  quickPreview: 'Aperçu rapide',
  bestQuality: 'Meilleure qualité',
  refreshStatus: 'Actualiser l’état',
  generation: (quality, status, percent) =>
    `Génération (${quality})${NBSP}: ${status} (${percent}${NBSP}%)`,
  serverSettings: 'Réglages du serveur',
  serverAddress: 'Adresse du serveur',
  accessToken: 'Jeton d’accès',
  testConnection: 'Tester la connexion',
  save: 'Enregistrer',
  appearance: 'Apparence',
  themeChoice: { system: 'Automatique', light: 'Clair', dark: 'Sombre' },
  photosTitle: 'Photos',
  notSentPhotos: 'Non envoyées',
};

/** The phone's texts in the language chosen at start-up. */
export const mobileText = localized<MobileText>({ en, fr });
