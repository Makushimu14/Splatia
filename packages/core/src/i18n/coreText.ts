import type { JobStatus, Quality } from '../types';
import { countLabel, localized } from './locale';

/** Texts shown by the shared code (presenters, server client), in every language. */
export interface CoreText {
  photos(count: number): string;
  quality: Record<Quality, string>;
  jobStatus: Record<JobStatus, string>;
  // Server client and settings
  cannotReachServer(reason?: string): string;
  requestFailed(status: number): string;
  invalidAddress: string;
  invalidToken: string;
  addressEmpty: string;
  invalidServerAddress(address: string): string;
  addressScheme: string;
  testingConnection: string;
  connected(serverVersion: string): string;
  settingsSaved: string;
  couldNotSaveSettings: string;
  settingsFirst: string;
  // Phone projects and photos
  couldNotReadProjects: string;
  projectNameRequired: string;
  couldNotDeleteProject: string;
  couldNotOpenPhotos: string;
  copyFailed: string;
  photosSkipped(count: number, names: string): string;
  couldNotKeep(list: string): string;
  photosSavedOnPhone(count: number): string;
  photosAlreadyInProject(count: number, names: string): string;
  couldNotDeletePhoto: string;
  photosSent(count: number): string;
  photosNotSent(count: number): string;
  couldNotSendPhotos: string;
  couldNotStartGeneration: string;
  couldNotReadGeneration: string;
  sendPhotosFirst: string;
  projectNotOnPhone: string;
  photoCopyMissing: string;
  uploadFailed: string;
  // Studio
  generationWaiting(quality: string): string;
  generating(quality: string, percent: number): string;
  generationFailed(error: string | null | undefined): string;
  couldNotLoadProjects: string;
  noModelYet(project: string): string;
  modelNotPly(project: string): string;
  modelEmpty(project: string): string;
  couldNotDownloadModel: string;
  notPlyFileName(file: string): string;
  invalidPlyFile(file: string): string;
  noSplats(file: string): string;
  couldNotReadFile(file: string): string;
}

const en: CoreText = {
  photos: (n) => countLabel('en', n, 'photo', 'photos'),
  quality: { fast: 'quick preview', final: 'best quality' },
  jobStatus: { queued: 'queued', running: 'running', succeeded: 'succeeded', failed: 'failed' },
  cannotReachServer: (reason) => `Cannot reach the server${reason ? `: ${reason}` : ''}`,
  requestFailed: (status) => `Request failed (${status})`,
  invalidAddress: 'Invalid address',
  invalidToken: 'Invalid access token',
  addressEmpty: 'Server address is empty',
  invalidServerAddress: (address) => `Invalid server address: ${address}`,
  addressScheme: 'Server address must start with http:// or https://',
  testingConnection: 'Testing the connection…',
  connected: (version) => `Connected (server ${version})`,
  settingsSaved: 'Settings saved',
  couldNotSaveSettings: 'Could not save the settings',
  settingsFirst: 'Set the server address and access token in Settings first',
  couldNotReadProjects: 'Could not read the projects',
  projectNameRequired: 'Project name is required',
  couldNotDeleteProject: 'Could not delete the project',
  couldNotOpenPhotos: 'Could not open the photos',
  copyFailed: 'copy failed',
  photosSkipped: (n, names) =>
    `${en.photos(n)} skipped (unsupported format, only JPEG and PNG): ${names}`,
  couldNotKeep: (list) => `Could not keep: ${list}`,
  photosSavedOnPhone: (n) => `${en.photos(n)} saved on the phone, ready to send`,
  photosAlreadyInProject: (n, names) =>
    `${en.photos(n)} already in the project, not added again: ${names}`,
  couldNotDeletePhoto: 'Could not delete the photo',
  photosSent: (n) => `${en.photos(n)} sent`,
  photosNotSent: (n) => `${en.photos(n)} could not be sent`,
  couldNotSendPhotos: 'Could not send the photos',
  couldNotStartGeneration: 'Could not start the generation',
  couldNotReadGeneration: 'Could not read the job status',
  sendPhotosFirst: 'Send the photos first: the project is not on the server yet',
  projectNotOnPhone: 'Project not found on this phone',
  photoCopyMissing: 'The copy of this photo is missing on the phone',
  uploadFailed: 'Upload failed',
  generationWaiting: (q) => `Generation waiting to start (${q})`,
  generating: (q, percent) => `Generating (${q})… ${percent}%`,
  generationFailed: (error) => `Last generation failed${error ? `: ${error}` : ''}`,
  couldNotLoadProjects: 'Could not load the projects',
  noModelYet: (p) => `"${p}" has no 3D model yet: generate it from the phone first.`,
  modelNotPly: (p) => `The model of "${p}" is not a PLY file.`,
  modelEmpty: (p) =>
    `The model of "${p}" is empty (made by an older test server): generate it again.`,
  couldNotDownloadModel: 'Could not download the model',
  notPlyFileName: (f) => `"${f}" is not a .ply file.`,
  invalidPlyFile: (f) => `"${f}" is not a valid PLY file.`,
  noSplats: (f) => `"${f}" contains no splats.`,
  couldNotReadFile: (f) => `Could not read "${f}"`,
};

/** French typography: a no-break space before ":", "%", and inside « ». */
const NBSP = ' ';
const quoted = (text: string) => `«${NBSP}${text}${NBSP}»`;
const agree = (n: number, singular: string, plural: string) => (n < 2 ? singular : plural);

const fr: CoreText = {
  photos: (n) => countLabel('fr', n, 'photo', 'photos'),
  quality: { fast: 'aperçu rapide', final: 'meilleure qualité' },
  jobStatus: {
    queued: 'en attente',
    running: 'en cours',
    succeeded: 'terminée',
    failed: 'échouée',
  },
  cannotReachServer: (reason) =>
    `Impossible de joindre le serveur${reason ? `${NBSP}: ${reason}` : ''}`,
  requestFailed: (status) => `La requête a échoué (${status})`,
  invalidAddress: 'Adresse invalide',
  invalidToken: 'Jeton d’accès invalide',
  addressEmpty: 'L’adresse du serveur est vide',
  invalidServerAddress: (address) => `Adresse de serveur invalide${NBSP}: ${address}`,
  addressScheme: 'L’adresse du serveur doit commencer par http:// ou https://',
  testingConnection: 'Test de la connexion…',
  connected: (version) => `Connecté (serveur ${version})`,
  settingsSaved: 'Réglages enregistrés',
  couldNotSaveSettings: 'Impossible d’enregistrer les réglages',
  settingsFirst: 'Renseignez d’abord l’adresse du serveur et le jeton d’accès dans Réglages',
  couldNotReadProjects: 'Impossible de lire les projets',
  projectNameRequired: 'Le nom du projet est obligatoire',
  couldNotDeleteProject: 'Impossible de supprimer le projet',
  couldNotOpenPhotos: 'Impossible d’ouvrir les photos',
  copyFailed: 'copie impossible',
  photosSkipped: (n, names) =>
    `${fr.photos(n)} ${agree(n, 'ignorée', 'ignorées')} (format non pris en charge, seulement JPEG et PNG)${NBSP}: ${names}`,
  couldNotKeep: (list) => `Impossible de garder${NBSP}: ${list}`,
  photosSavedOnPhone: (n) =>
    `${fr.photos(n)} ${agree(n, 'enregistrée', 'enregistrées')} sur le téléphone, ${agree(n, 'prête', 'prêtes')} à l’envoi`,
  photosAlreadyInProject: (n, names) =>
    `${fr.photos(n)} déjà dans le projet, non ${agree(n, 'ajoutée', 'ajoutées')} à nouveau${NBSP}: ${names}`,
  couldNotDeletePhoto: 'Impossible de supprimer la photo',
  photosSent: (n) => `${fr.photos(n)} ${agree(n, 'envoyée', 'envoyées')}`,
  photosNotSent: (n) =>
    `${fr.photos(n)} ${agree(n, 'n’a pas pu être envoyée', 'n’ont pas pu être envoyées')}`,
  couldNotSendPhotos: 'Impossible d’envoyer les photos',
  couldNotStartGeneration: 'Impossible de lancer la génération',
  couldNotReadGeneration: 'Impossible de lire l’état de la génération',
  sendPhotosFirst: `Envoyez d’abord les photos${NBSP}: le projet n’est pas encore sur le serveur`,
  projectNotOnPhone: 'Projet introuvable sur ce téléphone',
  photoCopyMissing: 'La copie de cette photo a disparu du téléphone',
  uploadFailed: 'Échec de l’envoi',
  generationWaiting: (q) => `Génération en attente (${q})`,
  generating: (q, percent) => `Génération en cours (${q})… ${percent}${NBSP}%`,
  generationFailed: (error) => `La dernière génération a échoué${error ? `${NBSP}: ${error}` : ''}`,
  couldNotLoadProjects: 'Impossible de charger les projets',
  noModelYet: (p) =>
    `${quoted(p)} n’a pas encore de modèle 3D${NBSP}: générez-le d’abord depuis le téléphone.`,
  modelNotPly: (p) => `Le modèle de ${quoted(p)} n’est pas un fichier PLY.`,
  modelEmpty: (p) =>
    `Le modèle de ${quoted(p)} est vide (créé par un ancien serveur de test)${NBSP}: générez-le à nouveau.`,
  couldNotDownloadModel: 'Impossible de télécharger le modèle',
  notPlyFileName: (f) => `${quoted(f)} n’est pas un fichier .ply.`,
  invalidPlyFile: (f) => `${quoted(f)} n’est pas un fichier PLY valide.`,
  noSplats: (f) => `${quoted(f)} ne contient aucun splat.`,
  couldNotReadFile: (f) => `Impossible de lire ${quoted(f)}`,
};

/** The shared code's texts in the language chosen at start-up. */
export const coreText = localized<CoreText>({ en, fr });
