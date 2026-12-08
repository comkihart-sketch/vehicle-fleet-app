import PublicScheduleBoard from "@/components/PublicScheduleBoard";

export const metadata = {
  title: "ตารางแผนการเดินรถประจำวัน | แผนกยานยนต์",
  description: "บอร์ดสาธารณะสำหรับตรวจสอบแผนการเดินรถประจำวันว่ารถแต่ละคันไปไหน",
};

export default function BoardPage() {
  return <PublicScheduleBoard />;
}
