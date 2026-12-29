import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { setPairing } from '../lib/media.ts'
import { forgetTicket, inspectScore, readTicket, rememberTicket, runScore, stopScore } from '../lib/score.ts'

beforeEach(()=>{
  setPairing('local-fixture')
  const storage = new Map<string,string>()
  vi.stubGlobal('localStorage',{
    getItem:(key:string)=>storage.get(key) ?? null,
    setItem:(key:string,value:string)=>storage.set(key,value),
    removeItem:(key:string)=>storage.delete(key),
  })
})
afterEach(()=>{
  setPairing('')
  vi.unstubAllGlobals()
})

test('resume uses the saved job after navigation and releases the runner copy only after collection', async ()=>{
  const first = new AbortController()
  const requests:string[] = []
  const notes:string[] = []
  vi.stubGlobal('fetch', async (url:string, init:RequestInit)=>{
    expect(url).toBe('http://127.0.0.1:8789/score')
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer local-fixture')
    const body = JSON.parse(String(init.body))
    requests.push(body.action)
    if (body.action==='inspect') return Response.json({model:'acestep-v15-turbo',cancellable:true})
    if (body.action==='submit') return Response.json({requestId:'local-id',cancellable:true})
    expect(body.requestId).toBe('local-id')
    if (body.action==='release') return Response.json({status:'released'})
    if (!first.signal.aborted) return Response.json({status:'running',stage:'generating',fraction:.5})
    return Response.json({data:'data:audio/mpeg;base64,YWJj'})
  })
  expect(await inspectScore(first.signal)).toEqual({model:'acestep-v15-turbo',cancellable:true})
  await expect(runScore({prompt:'Original',lyrics:'Private lyrics'},first.signal,{
    name:'Song', accepted:rememberTicket,
    progress:(note,amount)=>{notes.push(note);if(amount===.5) first.abort()},
  })).rejects.toMatchObject({name:'AbortError'})
  expect(notes).toContain('Creating music')
  const ticket = readTicket()
  expect(ticket).toEqual({name:'Song',id:'local-id',cancellable:true})
  if (!ticket) throw Error('Job was lost')
  const result = await runScore({},new AbortController().signal,{ticket})
  expect(result.type).toBe('audio/mpeg')
  expect(result.size).toBe(3)
  await stopScore(ticket,'release')
  forgetTicket(ticket)
  expect(readTicket()).toBeUndefined()
  expect(requests).toEqual(['inspect','submit','status','status','release'])
})

test('leaving during submission still stores the id, and cancelling explicitly uses a fresh request',async ()=>{
  const first = new AbortController()
  const requests:string[] = []
  vi.stubGlobal('fetch',async (_:string, init:RequestInit)=>{
    const body = JSON.parse(String(init.body))
    requests.push(body.action)
    if(body.action==='submit') {
      first.abort()
      return Response.json({requestId:'local-cancel',cancellable:true})
    }
    expect(init.signal?.aborted).toBe(false)
    expect(body).toEqual({action:'cancel',requestId:'local-cancel'})
    return Response.json({status:'cancelled'})
  })
  await expect(runScore({},first.signal,{accepted:rememberTicket})).rejects.toMatchObject({name:'AbortError'})
  const ticket = readTicket()
  if (!ticket) throw Error('Missing cancellation id')
  await stopScore(ticket,'cancel')
  const newer = {id:'external',name:'Track',cancellable:false}
  rememberTicket(newer)
  forgetTicket(ticket)
  expect(readTicket()).toEqual(newer)
  await stopScore(newer,'cancel')
  expect(requests).toEqual(['submit','cancel'])
})

test('rejected submission or invalid saved request never starts polling', async ()=>{
  const call = vi.fn(async ()=>Response.json({requestId:'bad/id'}))
  vi.stubGlobal('fetch',call)
  await expect(runScore({},new AbortController().signal,{accepted:rememberTicket})).rejects.toThrow('job number')
  expect(readTicket()).toBeUndefined()
  rememberTicket({id:'../not-an-id',name:'Song',cancellable:true})
  expect(readTicket()).toBeUndefined()
  expect(call).toHaveBeenCalledOnce()
})
