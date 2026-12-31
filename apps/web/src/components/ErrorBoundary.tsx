import React from "react";
/** Keeps a crash in one screen, or a page file replaced by a new release, from leaving a blank page. */
export class ErrorBoundary extends React.Component<{children:React.ReactNode},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){
  if(!this.state.failed)return this.props.children;
  return <section className="panel" role="alert"><h2>เปิดหน้านี้ไม่สำเร็จ</h2><p>อาจมีเวอร์ชันใหม่หรือการเชื่อมต่อขาดช่วง ข้อมูลที่บันทึกแล้วยังอยู่ครบ</p>
   <button type="button" className="btn primary" onClick={()=>window.location.reload()}>โหลดหน้าใหม่</button></section>;
 }
}
