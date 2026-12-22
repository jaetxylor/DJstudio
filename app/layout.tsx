import '@fontsource-variable/dm-sans/index.css'
import '@fontsource-variable/space-grotesk/index.css'
import './globals.css'
export const metadata={title:'Phase · DJ Studio',description:'Learn a transition, mix a set and play live to your friends.',icons:{icon:'/favicon.svg'}}
export const viewport={width:'device-width',initialScale:1,themeColor:'#0b0c0f'}
export default function Root({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
