require("dotenv").config();

const connectDatabase = require("../config/db");
const Service = require("../models/Service");
const Provider = require("../models/Provider");

const services = [
  {
    nameEn: "Doctor on Call",
    nameTa: "வீட்டிற்கு மருத்துவர் சேவை",
    descriptionEn: "Book a doctor visit at the patient's home.",
    descriptionTa: "நோயாளியின் வீட்டிற்கு மருத்துவர் வருகையை முன்பதிவு செய்யுங்கள்.",
    sortOrder: 1,
  },
  {
    nameEn: "Home Nursing Care",
    nameTa: "வீட்டு செவிலியர் பராமரிப்பு",
    descriptionEn: "Qualified nursing assistance at home.",
    descriptionTa: "வீட்டிலேயே தகுதியான செவிலியர் உதவி.",
    sortOrder: 2,
  },
  {
    nameEn: "Lab Sample Collection",
    nameTa: "ஆய்வக மாதிரி சேகரிப்பு",
    descriptionEn: "Home collection for supported laboratory tests.",
    descriptionTa: "ஆதரிக்கப்படும் ஆய்வக பரிசோதனைகளுக்கான வீட்டு மாதிரி சேகரிப்பு.",
    sortOrder: 3,
  },
  {
    nameEn: "Physiotherapy",
    nameTa: "உடற்பயிற்சி சிகிச்சை",
    descriptionEn: "Home physiotherapy and rehabilitation support.",
    descriptionTa: "வீட்டு உடற்பயிற்சி சிகிச்சை மற்றும் மறுவாழ்வு உதவி.",
    sortOrder: 4,
  },
  {
    nameEn: "Geriatric Care",
    nameTa: "முதியோர் பராமரிப்பு",
    descriptionEn: "Personalised support for older adults at home.",
    descriptionTa: "முதியவர்களுக்கு வீட்டிலேயே தனிப்பட்ட பராமரிப்பு.",
    sortOrder: 5,
  },
  {
    nameEn: "Ortho and Neuro Care",
    nameTa: "எலும்பியல் மற்றும் நரம்பியல் பராமரிப்பு",
    descriptionEn: "Home support for orthopaedic and neurological care plans.",
    descriptionTa: "எலும்பியல் மற்றும் நரம்பியல் சிகிச்சை திட்டங்களுக்கு வீட்டு ஆதரவு.",
    sortOrder: 6,
  },
  {
    nameEn: "Ambulance Service",
    nameTa: "ஆம்புலன்ஸ் சேவை",
    descriptionEn: "Request ambulance coordination from Prema's HomeCare.",
    descriptionTa: "பிரேமாஸ் ஹோம்கேர் மூலம் ஆம்புலன்ஸ் ஒருங்கிணைப்பைக் கோருங்கள்.",
    sortOrder: 7,
  },
];

const providers = [
  {
    type: "doctor",
    name: "Dr. Sample Doctor",
    qualification: "MBBS",
    specialisation: "General Medicine",
    experienceYears: 5,
    languages: ["English", "Tamil"],
    rating: 4.8,
  },
  {
    type: "nurse",
    name: "Sample Home Nurse",
    qualification: "B.Sc Nursing",
    specialisation: "Home Nursing",
    experienceYears: 4,
    languages: ["English", "Tamil"],
    rating: 4.7,
  },
];

async function run() {
  await connectDatabase();

  for (const service of services) {
    await Service.findOneAndUpdate(
      { nameEn: service.nameEn },
      { $set: { ...service, active: true } },
      { upsert: true, new: true }
    );
  }

  for (const provider of providers) {
    await Provider.findOneAndUpdate(
      { name: provider.name, type: provider.type },
      { $set: { ...provider, active: true } },
      { upsert: true, new: true }
    );
  }

  console.log("Services and sample providers seeded.");
  process.exit(0);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
