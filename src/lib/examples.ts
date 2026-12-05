/** Sample situations users can load with one tap, to see how CallCheck works. */
export const EXAMPLES = [
  {
    id: 'courier',
    label: 'Courier + police',
    text: 'I got a call from FedEx saying a parcel in my name has 5 fake passports and MDMA drugs. They transferred me to Mumbai Police. The officer in uniform on Skype video call said I am under digital arrest, I must not tell my family and must stay on the call. He said to transfer my savings to an RBI verification account within 2 hours or I will go to jail.',
  },
  {
    id: 'cbi',
    label: 'CBI money laundering',
    text: 'A CBI officer called and said my Aadhaar number is linked to a money laundering case and an arrest warrant is issued. He sent a Supreme Court order on WhatsApp. He asked for my bank account details and OTP to verify my money is clean. He said this is confidential and I should not inform anyone.',
  },
  {
    id: 'bank',
    label: 'Normal bank message',
    text: 'I got an SMS from my bank saying my monthly statement for November is ready and I can download it from the official app.',
  },
] as const;
