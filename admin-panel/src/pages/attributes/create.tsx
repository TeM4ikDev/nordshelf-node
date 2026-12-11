import { MinusCircleOutlined, PlusOutlined } from "@ant-design/icons";
import { Create, useForm } from "@refinedev/antd";
import { Button, Form, Input, Select, Space } from "antd";
import { AttributeTypeOptions, AttributeTypes } from "../../types/catalog";
import { FormCard } from "../../components/form-card";

export const AttributeCreate = () => {
  const { formProps, saveButtonProps } = useForm({ meta: { dataProviderName: "catalog" } });

  const type = Form.useWatch("type", formProps.form);

  return (
    <Create saveButtonProps={saveButtonProps}>
      <FormCard title="Attribute details">
        <Form {...formProps} layout="vertical">
          <Form.Item
            label="Code"
            name="code"
            rules={[{ required: true, pattern: /^[a-z0-9_]+$/, message: "Lowercase letters, digits and underscores only" }]}
          >
            <Input />
          </Form.Item>
          <Form.Item label="Name" name="name" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item label="Type" name="type" rules={[{ required: true }]}>
            <Select options={AttributeTypeOptions} />
          </Form.Item>

          {type === AttributeTypes.Enum && (
            <Form.List name="options">
              {(fields, { add, remove }) => (
                <>
                  <label>Options</label>
                  {fields.map((field) => (
                    <Space key={field.key} style={{ display: "flex", marginBottom: 8 }}>
                      <Form.Item {...field} rules={[{ required: true, message: "Required" }]} noStyle>
                        <Input placeholder="Option value" />
                      </Form.Item>
                      <MinusCircleOutlined onClick={() => remove(field.name)} />
                    </Space>
                  ))}
                  <Button type="dashed" onClick={() => add()} icon={<PlusOutlined />} block>
                    Add option
                  </Button>
                </>
              )}
            </Form.List>
          )}
        </Form>
      </FormCard>
    </Create>
  );
};
