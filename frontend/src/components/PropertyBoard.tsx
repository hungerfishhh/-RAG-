import type { PropertyItem, UnitItem } from "../lib/types";

interface PropertyBoardProps { properties: PropertyItem[]; units: UnitItem[]; }

export function PropertyBoard({ properties, units }: PropertyBoardProps) {
  const aureliaSkyline = properties.find((property) => property.name === "奥瑞天境") ?? {
    id: properties[0]?.id ?? 1,
    name: "奥瑞天境",
    city: "上海",
    district: "核心区",
    address: "奥瑞天境项目销售中心",
    average_price: properties[0]?.average_price ?? 0,
    status: properties[0]?.status ?? "在售",
    tags: "高端改善,核心资产,统一房源池",
    description: "系统当前只维护奥瑞天境一个楼盘，所有上传文件必须是该项目的房源相关信息。",
  };
  const propertyUnits = units.filter((unit) => unit.property_id === aureliaSkyline.id || properties.length !== 1);
  return (
    <section className="panel property-board">
      <div className="section-title"><span>唯一楼盘</span><strong>奥瑞天境房源资产池</strong></div>
      <div className="property-grid">
        <article className="property-card featured-property">
          <div><span className="badge">{aureliaSkyline.status}</span><h3>{aureliaSkyline.name}</h3><p>{aureliaSkyline.description}</p></div>
          <dl>
            <div><dt>区域</dt><dd>{aureliaSkyline.city} · {aureliaSkyline.district}</dd></div>
            <div><dt>均价</dt><dd>{aureliaSkyline.average_price ? `${aureliaSkyline.average_price.toLocaleString()} 元/㎡` : "待录入"}</dd></div>
            <div><dt>地址</dt><dd>{aureliaSkyline.address}</dd></div>
          </dl>
          <div className="unit-list">
            {propertyUnits.slice(0, 6).map((unit) => (
              <div className="unit-row" key={unit.id}><span>{unit.building}-{unit.room_no}</span><strong>{unit.layout}</strong><em>{unit.total_price_wan}万</em></div>
            ))}
            {propertyUnits.length === 0 && <p className="muted-text">暂无已识别房源，请在“房源资料上传”中导入标准文件。</p>}
          </div>
        </article>
      </div>
    </section>
  );
}

