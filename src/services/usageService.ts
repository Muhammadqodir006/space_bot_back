import {prisma} from "../db/prisma";

export function logUsage(telegramId: number, action: string) {
    prisma.usageLog.create({
        data: { telegramId: BigInt(telegramId), action}
    }).catch((err) => console.warn("Usage log yozilmadi: ", err.message));
}