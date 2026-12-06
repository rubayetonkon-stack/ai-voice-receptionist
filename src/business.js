// Fictional sample business used by the demo. All data is made up.
export const BUSINESS = {
  name: "BrightSmile Dental Care",
  nameBn: "ব্রাইটস্মাইল ডেন্টাল কেয়ার",
  area: "Dhanmondi, Dhaka",
  areaBn: "ধানমন্ডি, ঢাকা",
  hours: "Saturday to Thursday, 10:00 AM to 8:00 PM. Closed on Friday.",
  hoursBn: "শনিবার থেকে বৃহস্পতিবার, সকাল ১০টা থেকে রাত ৮টা। শুক্রবার বন্ধ।",
  services: [
    { name: "Consultation and check-up", nameBn: "কনসালটেশন ও চেক-আপ", price: "৳500" },
    { name: "Scaling and polishing (teeth cleaning)", nameBn: "স্কেলিং ও পলিশিং (দাঁত পরিষ্কার)", price: "৳1,500" },
    { name: "Tooth filling", nameBn: "দাঁতের ফিলিং", price: "from ৳2,000" },
    { name: "Root canal treatment", nameBn: "রুট ক্যানেল ট্রিটমেন্ট", price: "from ৳8,000" },
    { name: "Teeth whitening", nameBn: "দাঁত সাদা করা (হোয়াইটেনিং)", price: "৳6,000" },
    { name: "Tooth extraction", nameBn: "দাঁত তোলা", price: "from ৳1,200" },
    { name: "Braces consultation", nameBn: "ব্রেসেস কনসালটেশন", price: "৳1,000" },
    { name: "Kids dental care", nameBn: "শিশুদের দাঁতের চিকিৎসা", price: "from ৳600" },
  ],
  faq: [
    "Doctors: Dr. A. Rahman (general and root canal) and Dr. S. Akter (orthodontics, kids). Sample names.",
    "Payment: cash, card, bKash and Nagad are accepted.",
    "Walk-ins are welcome, but appointments are recommended. Same-day slots are often available.",
    "Emergency toothache: call-back within 30 minutes during opening hours.",
    "Parking: limited parking in front of the building.",
    "First visit includes a free basic X-ray review with consultation.",
  ],
};

export function businessBlock() {
  const b = BUSINESS;
  return [
    `Business: ${b.name} (${b.nameBn}), a dental clinic in ${b.area}.`,
    `Opening hours: ${b.hours} / ${b.hoursBn}`,
    "Services and prices (BDT):",
    ...b.services.map((s) => `- ${s.name} / ${s.nameBn}: ${s.price}`),
    "Other facts:",
    ...b.faq.map((f) => `- ${f}`),
  ].join("\n");
}
