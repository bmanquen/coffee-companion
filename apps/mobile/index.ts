import 'expo-router/entry'
import { API_URL_DEV_TAG } from './src/auth/config'

// Keep the tag in the entry graph. A lazy Metro client bundle can omit App.tsx.
void API_URL_DEV_TAG
