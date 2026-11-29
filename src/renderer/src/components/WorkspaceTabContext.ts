import {createContext} from 'react'
export const WorkspaceTabContext=createContext({id:'default',active:true,setTitle:(_title:string)=>{}})
