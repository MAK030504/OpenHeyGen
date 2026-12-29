import { Button, Notice } from '@openheygen/ui-theme';
import { useTask } from '../../pages/common/use-task.ts';

/** Both examples ship with the app. Loading one uses the same path as a user upload. */
export function ExampleFile({load,photo=false}:{load:(blob:Blob,name:string)=>unknown;photo?:boolean}) {
  const task=useTask();
  const open=()=>void task.run(async({signal})=>{
    const response=await fetch(import.meta.env.BASE_URL+(photo?'showcase/hero-ocean.jpg':'examples/postcard.mp4'),{signal});
    if (!response.ok) throw Error('Could not load the example. Try again or open your own file.');
    const blob=await response.blob();
    signal.throwIfAborted();
    await load(blob,photo?'Ocean example.jpg':'Postcard example.mp4');
  });
  return <><Button disabled={task.busy} onClick={open}>{photo?'Try a sample photo':'Try a sample clip'}</Button>
    {task.error && <Notice tone="danger">{task.error}</Notice>}</>;
}
