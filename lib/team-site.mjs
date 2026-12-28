import {ROOT,safeUrl} from './graph.mjs';

export const TEAM_SITE='https://beijing101.sharepoint.com/sites/101IDMicrofilm2nd';
export const TEAM_ROOT=Object.freeze({
  drive:'b!6IBHC67vnUaz9FICCzXCjNFT8CFG4JxEp9M1ZIqMxH0AN75IeBh6TJugLFiJ3qO5',
  id:'01WG3SWSDLW3AKWEY2MZGLX5RTFQ4J7DZR'
});
// Microsoft checks access to every item. These are only library locations.
export const TEAM_OFFICE=Object.freeze({drive:TEAM_ROOT.drive,id:'01WG3SWSD37VUPMOUTHVHL44I5NAHQ77N3'});
export const TEAM_ARCHIVE=Object.freeze({drive:TEAM_ROOT.drive,id:'01WG3SWSARXA2FT7TYGZFK3KR4BNZBF6JK'});
const library=TEAM_SITE+'/Shared Documents';
export function teamPath(item,parts=[]){
  try{
    const u=new URL(safeUrl(item.webUrl));
    return !item.remoteItem&&['Apps','应用','應用程式'].some(dir=>u.origin+decodeURIComponent(u.pathname)===library+'/'+[dir,'101ID Microfilm 2nd',ROOT,...parts].join('/'));
  }catch{return false}
}
