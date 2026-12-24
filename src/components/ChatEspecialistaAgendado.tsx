import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { getSessionToken } from '../auth/session';
import type { Agendamento } from '../types';

type Msg={autor:string;texto?:string|null;arquivo_url?:string|null;created_at?:string};
const api='https://triagem-api.onrender.com';
const endpoint=(id:number,suffix='')=>api+'/api/consulta/'+id+suffix;
async function request(id:number,suffix='',body?:unknown,form?:FormData){
 const token=await getSessionToken();if(!token)throw Error('Sessão expirada. Entre novamente.');
 const headers:Record<string,string>={Authorization:'Bearer '+token};
 if(body)headers['Content-Type']='application/json';
 const r=await fetch(endpoint(id,suffix),{method:body||form?'POST':'GET',headers,body:form||(body?JSON.stringify(body):undefined)});
 const d=await r.json().catch(()=>({}));if(!r.ok||!d.ok)throw Error(d.error||'Não foi possível abrir a consulta.');return d;
}
export default function ChatEspecialistaAgendado({item,onVoltar}:{item:Agendamento;onVoltar:()=>void}){
 const [msgs,setMsgs]=useState<Msg[]>([]),[text,setText]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(true),[sending,setSending]=useState(false),[ended,setEnded]=useState(false);
 const scroll=useRef<ScrollView>(null),inFlight=useRef(false),active=useRef(true);
 const refresh=useCallback(async()=>{if(inFlight.current)return;inFlight.current=true;try{
   const d=await request(item.id);if(!active.current)return;
   setMsgs(d.mensagens||[]);setEnded(['encerrada','encerrado','cancelada','cancelado'].includes(d.agendamento?.status));setError('');
 }catch(e){if(active.current)setError(e instanceof Error?e.message:'Falha de conexão.');}finally{inFlight.current=false;if(active.current)setLoading(false);}},[item.id]);
 useEffect(()=>{active.current=true;void refresh();const timer=setInterval(()=>void refresh(),5000);return()=>{active.current=false;clearInterval(timer);};},[refresh]);
 async function send(file?:DocumentPicker.DocumentPickerAsset){
   if(sending||ended)return;const value=text.trim();if(!value&&!file)return;setSending(true);
   try{
    if(file){const fd=new FormData();fd.append('arquivo',{uri:file.uri,name:file.name,type:file.mimeType||'application/octet-stream'} as any);fd.append('texto',value);await request(item.id,'/upload',undefined,fd);}
    else await request(item.id,'/mensagem',{texto:value});
    setText('');await refresh();
   }catch(e){Alert.alert('Não foi possível enviar',e instanceof Error?e.message:'Tente novamente.');}finally{setSending(false);}
 }
 async function pick(){try{const d=await DocumentPicker.getDocumentAsync({type:['application/pdf','image/*'],copyToCacheDirectory:true});if(!d.canceled){const f=d.assets[0];if((f.size||0)>10*1024*1024){Alert.alert('Arquivo muito grande','Limite de 10 MB.');return;}await send(f);}}catch{Alert.alert('Arquivo indisponível','Tente novamente.');}}
 function open(url:string){try{const u=new URL(url);if(u.protocol==='https:'&&(u.hostname==='triagem-api.onrender.com'||u.hostname.endsWith('.consultaja24h.com.br')||u.hostname==='consultaja24h.com.br'))void Linking.openURL(url).catch(()=>Alert.alert('Não foi possível abrir o documento'));else Alert.alert('Link inválido');}catch{Alert.alert('Link inválido');}}
 const diff=Date.now()-+new Date(item.horario_agendado);const canSend=!ended&&diff>=-15*60000&&diff<=120*60000;
 return <SafeAreaView style={s.safe}><KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}>
  <View style={s.header}><Pressable accessibilityRole="button" onPress={onVoltar} style={s.back}><Text style={s.backText}>‹ Voltar</Text></Pressable><View style={{flex:1}}><Text style={s.name}>{item.profissional_nome||'Especialista'}</Text><Text style={s.sub}>Consulta por chat</Text></View></View>
  {loading?<ActivityIndicator color="#16c783" style={{margin:16}}/>:null}
  {!!error&&<Pressable onPress={()=>void refresh()} style={{padding:14}}><Text style={s.sub}>{error} · Atualizar</Text></Pressable>}
  <ScrollView ref={scroll} contentContainerStyle={{padding:16,gap:10}} onContentSizeChange={()=>scroll.current?.scrollToEnd({animated:false})}>
  {!msgs.length&&!loading&&!error?<Text style={s.sub}>Sua conversa aparecerá aqui.</Text>:null}
  {msgs.map((m,i)=><View key={i+'-'+(m.created_at||'')} style={[s.bubble,m.autor==='paciente'?s.mine:s.other]}>{!!m.texto&&<Text style={s.msg}>{m.texto}</Text>}{!!m.arquivo_url&&<Pressable accessibilityRole="button" onPress={()=>open(m.arquivo_url!)}><Text style={[s.msg,{textDecorationLine:'underline',fontWeight:'700'}]}>Abrir documento</Text></Pressable>}</View>)}
  </ScrollView>
  {canSend?<View style={s.composer}><Pressable disabled={sending} onPress={()=>void pick()} accessibilityLabel="Anexar documento"><Text style={s.backText}>＋</Text></Pressable><TextInput value={text} onChangeText={setText} style={s.input} placeholder="Digite sua mensagem" placeholderTextColor="#a1b4a9" multiline/><Pressable disabled={sending||!text.trim()} onPress={()=>void send()}><Text style={s.backText}>{sending?'…':'Enviar'}</Text></Pressable></View>:<Text style={[s.sub,{padding:16,textAlign:'center'}]}>{ended?'Consulta encerrada.':'O chat será liberado no horário da consulta.'}</Text>}
 </KeyboardAvoidingView></SafeAreaView>;
}
const s=StyleSheet.create({safe:{flex:1,backgroundColor:'#091611'},header:{padding:14,flexDirection:'row',alignItems:'center',borderBottomColor:'#284337',borderBottomWidth:1,gap:16},back:{padding:8},backText:{color:'#71e0a6',fontWeight:'700',fontSize:16},name:{color:'#eff8f1',fontSize:17,fontWeight:'700'},sub:{color:'#a8c2b4',fontSize:13},bubble:{maxWidth:'88%',borderRadius:14,padding:12},mine:{alignSelf:'flex-end',backgroundColor:'#176943'},other:{alignSelf:'flex-start',backgroundColor:'#203a2e'},msg:{color:'#f4fff7',fontSize:15,lineHeight:21},composer:{padding:12,flexDirection:'row',alignItems:'center',gap:12,borderTopWidth:1,borderTopColor:'#284337'},input:{flex:1,color:'#fff',minHeight:44,maxHeight:100,padding:10,borderWidth:1,borderColor:'#365347',borderRadius:12,fontSize:15}});
