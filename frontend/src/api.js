import axios from 'axios'

const api = axios.create({
  baseURL: '',
  timeout: 30000,
})

export async function extractStream(url) {
  const { data } = await api.post('/api/extract', { url })
  return data
}
