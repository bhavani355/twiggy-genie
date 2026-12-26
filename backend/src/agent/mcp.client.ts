import { recordTool } from "./metrics.js";
import {
  Client,
  StreamableHTTPClientTransport
} from "@modelcontextprotocol/client";

// Allowed MCP tools
export const ALLOWED_TOOLS = [
  "search_restaurants",
  "get_menu",
  "view_cart",
  "add_to_cart",
  "preview_order",
  "place_order",
  "track_order",
  "cancel_order"
] as const;

export type ToolName = typeof ALLOWED_TOOLS[number];

// MCP client error handling
export class MCPClientError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MCPClientError";
  }
}

// Create a separate MCP client for each authenticated user
export async function createAgentMCPClient(
  token: string
) {

  if (!token || !token.trim()) {
    throw new MCPClientError(
      "Authentication token is required"
    );
  }

  const port = Number(process.env.PORT) || 5000;

  const endpoint = new URL(
    `http://127.0.0.1:${port}/mcp`
  );

  const client = new Client({
    name: "twiggy-genie-ai-agent",
    version: "1.0.0"
  });

  const transport =
    new StreamableHTTPClientTransport(
      endpoint,
      {
        requestInit: {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      }
    );

  try {

    // Connect to MCP server
    await client.connect(transport);

    // Discover available MCP tools
    const response = await client.listTools();

    // Allow only registered commerce tools
    const availableTools = response.tools.filter(
      tool =>
        ALLOWED_TOOLS.some(
          allowed => allowed === tool.name
        )
    );

    // Verify all required tools are available
    const missingTools = ALLOWED_TOOLS.filter(
      name =>
        !availableTools.some(
          tool => tool.name === name
        )
    );

    if (missingTools.length > 0) {
      throw new MCPClientError(
        `Missing MCP tools: ${missingTools.join(", ")}`
      );
    }

    // Return available tool definitions
    function getTools() {
      return availableTools.map(tool => ({
        name: tool.name,
        description: tool.description ?? "",
        inputSchema: tool.inputSchema
      }));
    }

    // Execute an allowed MCP tool
    async function executeTool(
      name: ToolName,
      args: Record<string, unknown> = {}
    ) {

      const allowed = ALLOWED_TOOLS.some(
        tool => tool === name
      );

      if (!allowed) {
        throw new MCPClientError(
          "Unauthorized tool requested"
        );
      }

      try {

        recordTool(name);
        const result = await client.callTool({
          name,
          arguments: args
        });

        // Handle tool execution errors
        if (result.isError) {

          const errorContent = result.content.find(
            item => item.type === "text"
          );

          const message =
            errorContent?.type === "text"
              ? errorContent.text
              : "Tool execution failed";

          throw new MCPClientError(message);
        }

        // Validate structured response
        if (!result.structuredContent) {
          throw new MCPClientError(
            "Invalid MCP tool response"
          );
        }

        return result.structuredContent;

      } catch (error) {

        if (error instanceof MCPClientError) {
          throw error;
        }

        throw new MCPClientError(
          `Unable to execute MCP tool: ${name}`
        );
      }
    }

    // Close client connection
    async function close() {
      await client.close();
    }

    return {
      getTools,
      executeTool,
      close
    };

  } catch (error) {

    await client.close().catch(() => {});

    if (error instanceof MCPClientError) {
      throw error;
    }

    throw new MCPClientError(
      "Unable to connect to MCP server"
    );
  }
}