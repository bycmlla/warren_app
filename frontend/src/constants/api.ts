import Constants from 'expo-constants';

/** API publicada no Render. Usada pelos builds de produção quando EXPO_PUBLIC_API_URL não é definida. */
const PRODUCTION_API_URL = 'https://nxs-api-01.onrender.com';

const configured = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');

// Só em desenvolvimento (Metro), sem EXPO_PUBLIC_API_URL, a API é procurada na máquina do Metro
// (porta 3000). Um build de produção (APK) nunca aponta para localhost ou IP local.
const devHost = Constants.expoConfig?.hostUri?.split(':')[0];
const developmentUrl = `http://${devHost ?? 'localhost'}:3000`;

export const ApiUrl = configured || (__DEV__ ? developmentUrl : PRODUCTION_API_URL);

/** Endereço completo de um arquivo servido pela API (capas e banners vêm como caminho relativo). */
export const fileUrl = (value: string | null | undefined) =>
  !value ? null : value.startsWith('/') ? `${ApiUrl}${value}` : /^https?:\/\//i.test(value) ? value : null;
