import { catalogService } from "@/services/catalog.service";
import type { IProductSummary } from "@/types/catalog";
import { useEffect, useState } from "react";

export type OrderProducts = Record<number, IProductSummary | null>;

const NO_PRODUCTS: OrderProducts = {};
const ID_SEPARATOR = ",";

export const useOrderProducts = (productIds: number[]): OrderProducts => {
    const uniqueIds = [...new Set(productIds)].sort((a, b) => a - b);
    const key = uniqueIds.join(ID_SEPARATOR);
    const [loaded, setLoaded] = useState<{ key: string; products: OrderProducts }>({ key: "", products: NO_PRODUCTS });

    useEffect(() => {
        if (!key) return;

        let cancelled = false;
        const idList = key.split(ID_SEPARATOR).map(Number);

        Promise.all(idList.map((id) => catalogService.findProduct(id))).then((results) => {
            if (cancelled) return;

            setLoaded({ key, products: Object.fromEntries(idList.map((id, index) => [id, results[index]])) });
        });

        return () => {
            cancelled = true;
        };
    }, [key]);

    return loaded.key === key ? loaded.products : NO_PRODUCTS;
};
