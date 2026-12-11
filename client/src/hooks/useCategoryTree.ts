import { catalogService } from "@/services/catalog.service";
import type { ICategoryNode } from "@/types/catalog";
import { useEffect, useState } from "react";

const NONE: ICategoryNode[] = [];

export const useCategoryTree = (): ICategoryNode[] => {
    const [categories, setCategories] = useState<ICategoryNode[]>(NONE);

    useEffect(() => {
        let cancelled = false;

        catalogService
            .getCategories()
            .then((tree) => {
                if (!cancelled) setCategories(tree);
            })
            .catch(() => {
                if (!cancelled) setCategories(NONE);
            });

        return () => {
            cancelled = true;
        };
    }, []);

    return categories;
};
