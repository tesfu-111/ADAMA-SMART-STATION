import path from 'path';

export const DATA_DIR = path.resolve(process.cwd(), 'data');

export const DB_FILE = path.join(DATA_DIR, 'station_store.json');

export const NEWS_MEDIA_DIR = path.join(DATA_DIR, 'news_media');

export const CITY_MEDIA_DIR = path.join(DATA_DIR, 'city_media');

export const RECEIPTS_DIR = path.join(DATA_DIR, 'receipts');
