import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const grp = await prisma.menu.findUnique({ where: { slug: "master-data" } });
  if (grp) {
    await prisma.menu.upsert({
      where: { slug: "payment-methods" },
      update: {},
      create: {
        slug: "payment-methods",
        label: "Metode Pembayaran",
        path: "/master/payment-methods",
        icon: "CreditCard",
        parentId: grp.id,
        sortOrder: 10,
      },
    });
    await prisma.menu.upsert({
      where: { slug: "banks" },
      update: {},
      create: {
        slug: "banks",
        label: "Master Bank",
        path: "/master/banks",
        icon: "Landmark",
        parentId: grp.id,
        sortOrder: 11,
      },
    });
  }

  await prisma.paymentMethod.createMany({
    skipDuplicates: true,
    data: [
      { name: "Transfer Bank", type: "BANK" },
      { name: "Tunai / Cash", type: "NON_BANK" },
      { name: "QRIS / E-Wallet", type: "NON_BANK" },
      { name: "Tempo / Giro", type: "BANK" },
    ],
  });

  await prisma.bank.createMany({
    skipDuplicates: true,
    data: [
      { code: "BCA", name: "Bank Central Asia", accountNo: "7770123456", accountName: "PT Casandra Utama" },
      { code: "MANDIRI", name: "Bank Mandiri", accountNo: "1300098765432", accountName: "PT Casandra Utama" },
      { code: "BRI", name: "Bank Rakyat Indonesia", accountNo: "000501001234301", accountName: "Casandra Garment" },
    ],
  });

  await prisma.size.upsert({
    where: { name: "All Size" },
    update: { noPrefix: true },
    create: { name: "All Size", sortOrder: 7, noPrefix: true },
  });

  console.log("Sinkronisasi menu, metode pembayaran, bank, dan ukuran All Size selesai tanpa menghapus data lama!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
