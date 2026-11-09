export interface Area {
  slug: string
  name: string
  zone: 'TRUNG_TAM' | 'NAM' | 'BA_NA' | 'MY_SON' | 'CU_LAO_CHAM'
  lat: number
  lng: number
}