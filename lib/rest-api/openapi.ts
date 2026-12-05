import { PUBLIC_ENDPOINTS } from "./public-catalog";
import type { EndpointParam } from "./types";
function schema(param: EndpointParam) {
  const type = ["integer", "number", "boolean"].includes(param.type) ? param.type : "string";
  return { type, ...(param.enum?.length ? { enum: param.enum } : {}), ...(param.min !== undefined && type !== "string" ? { minimum: param.min } : {}), ...(param.max !== undefined && type !== "string" ? { maximum: param.max } : {}) };
}
export function openApiDocument(base: string) {
  return { openapi: "3.1.0", info: { title: "Vierra & Aomi REST API", version: "1.0.0", description: "Katalog REST API Aomi. Parameter dan respons binary mengikuti referensi tiap fitur." }, servers: [{ url: base }], components: { securitySchemes: { ApiKey: { type: "apiKey", in: "header", name: "x-api-key" }, QueryApiKey: { type: "apiKey", in: "query", name: "apikey" } } }, security: [{ ApiKey: [] }, { QueryApiKey: [] }], paths: Object.fromEntries(PUBLIC_ENDPOINTS.map(endpoint => {
    const properties = Object.fromEntries(endpoint.params.map(param => [param.name, { ...schema(param), description: param.description }]));
    const responses = { "200": { description: "JSON atau berkas dari sumber.", content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, author: { type: "string" }, data: {}, meta: { type: "object" } } } }, "image/*": { schema: { type: "string", format: "binary" } } } }, "400": { description: "Parameter tidak valid." }, "429": { description: "Rate limit." }, "502": { description: "Sumber gagal." }, "503": { description: "Provider belum dikonfigurasi atau tidak tersedia." }, "504": { description: "Sumber melewati batas waktu." } };
    return [endpoint.path, { get: { operationId: endpoint.id, summary: endpoint.name, description: endpoint.description, tags: [endpoint.category], parameters: endpoint.params.map(param => ({ name: param.name, in: "query", required: param.required, description: param.description, schema: schema(param) })), responses }, post: { operationId: `${endpoint.id}-post`, summary: endpoint.name, tags: [endpoint.category], requestBody: { required: endpoint.params.some(param => param.required), content: { "application/json": { schema: { type: "object", properties, required: endpoint.params.filter(param => param.required).map(param => param.name), additionalProperties: false } } } }, responses } }];
  })) };
}
