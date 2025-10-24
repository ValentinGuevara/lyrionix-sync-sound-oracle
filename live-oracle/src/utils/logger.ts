export const log = (msg: string) => {
  const timestamp = new Date().toISOString()
  console.log(`[${timestamp}] ${msg}`)
}
