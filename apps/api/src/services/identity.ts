/** users.line_subject holds one login identity: LINE's user ID as it is, or Google's with this prefix. */
export const GOOGLE_PREFIX="google:";
/** Google accounts have no LINE inbox, so nothing addressed to LINE may use their subject. */
export const isLineSubject=(subject:string)=>!subject.startsWith(GOOGLE_PREFIX);
