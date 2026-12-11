import { DeleteButton, List, useTable } from "@refinedev/antd";
import type { CrudFilters, HttpError } from "@refinedev/core";
import { PictureOutlined } from "@ant-design/icons";
import { Image, Input, Select, Table, Tag, Typography } from "antd";
import { useEffect, useState } from "react";
import { Panel } from "../../components/panel";
import { request } from "../../providers/http";
import { clickableRow } from "../../utils";
import { ProductDrawer } from "./ProductDrawer";
import { ProductStatusOptions, type ICategory, type IProduct } from "../../types/catalog";

const { Text } = Typography;

const flatten = (nodes: ICategory[]): ICategory[] => nodes.flatMap((node) => [node, ...flatten(node.children ?? [])]);

const THUMB_SIZE = 44;

const Thumbnail = ({ src, name }: { src?: string; name: string }) =>
  src ? (
    <Image
      src={src}
      alt={name}
      width={THUMB_SIZE}
      height={THUMB_SIZE}
      preview={false}
      style={{ objectFit: "contain", borderRadius: 10, background: "var(--admin-tile)", padding: 3 }}
    />
  ) : (
    <span aria-hidden className="thumb" style={{ width: THUMB_SIZE, height: THUMB_SIZE }}>
      <PictureOutlined style={{ opacity: 0.35 }} />
    </span>
  );

interface FilterState {
  categoryId?: number;
  status?: string;
  search?: string;
}

const statusColor = (status: string) => (status === "active" ? "green" : status === "draft" ? "gold" : "default");

export const ProductList = () => {
  const [categories, setCategories] = useState<ICategory[]>([]);
  const [filterState, setFilterState] = useState<FilterState>({});
  const [selected, setSelected] = useState<IProduct | null>(null);

  useEffect(() => {
    request<ICategory[]>("catalog/admin/categories").then((res) =>
      setCategories(flatten(res)),
    );
  }, []);

  const { tableProps, setFilters } = useTable<IProduct, HttpError>({
    resource: "products",
    meta: { dataProviderName: "catalog" },
    pagination: { pageSize: 20 },
  });

  const applyFilters = (next: FilterState) => {
    const filters: CrudFilters = [];

    if (next.categoryId !== undefined) filters.push({ field: "categoryId", operator: "eq", value: next.categoryId });
    if (next.status !== undefined) filters.push({ field: "status", operator: "eq", value: next.status });
    if (next.search) filters.push({ field: "search", operator: "contains", value: next.search });

    setFilterState(next);
    setFilters(filters, "replace");
  };

  const categoryName = (id: number) => categories.find((category) => category.id === id)?.name ?? id;

  return (
    <List>
      <Panel
        toolbar={
          <>
        <Input.Search
          allowClear
          placeholder="Search by name, SKU or ID"
          style={{ width: 280 }}
          onSearch={(value) => applyFilters({ ...filterState, search: value.trim() || undefined })}
        />
        <Select
          allowClear
          placeholder="Filter by category"
          style={{ width: 220 }}
          options={categories.map((category) => ({ label: category.name, value: category.id }))}
          onChange={(value) => applyFilters({ ...filterState, categoryId: value })}
        />
        <Select
          allowClear
          placeholder="Filter by status"
          style={{ width: 160 }}
          options={ProductStatusOptions}
          onChange={(value) => applyFilters({ ...filterState, status: value })}
        />
          </>
        }
      >
      <Table<IProduct> {...tableProps} rowKey="id" scroll={{ x: true }} onRow={(record) => clickableRow(() => setSelected(record))}>
        <Table.Column
          dataIndex="images"
          title=""
          width={THUMB_SIZE + 24}
          render={(images: string[] | undefined, record: IProduct) => <Thumbnail src={images?.[0]} name={record.name} />}
        />
        <Table.Column
          dataIndex="name"
          title="Product"
          render={(name: string, record: IProduct) => (
            <div className="cell-stack" style={{ minWidth: 220 }}>
              <Text strong>{name}</Text>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {record.sku}
              </Text>
            </div>
          )}
        />
        <Table.Column dataIndex="categoryId" title="Category" render={(value: number) => categoryName(value)} />
        <Table.Column
          dataIndex="priceMinor"
          title="Price"
          render={(value: number, record: IProduct) => `${(value / 100).toFixed(2)} ${record.currency}`}
        />
        <Table.Column dataIndex="status" title="Status" render={(value: string) => <Tag color={statusColor(value)}>{value}</Tag>} />
        <Table.Column
          title=""
          width={64}
          render={(_, record: IProduct) => (
            <span onClick={(event) => event.stopPropagation()}>
              <DeleteButton
                hideText
                size="small"
                recordItemId={record.id}
                resource="products"
                meta={{ dataProviderName: "catalog" }}
              />
            </span>
          )}
        />
      </Table>
      </Panel>

      <ProductDrawer
        product={selected}
       
        categoryName={selected ? categoryName(selected.categoryId) : ""}
        statusColor={statusColor(selected?.status ?? "")}
        onClose={() => setSelected(null)}
      />
    </List>
  );
};
